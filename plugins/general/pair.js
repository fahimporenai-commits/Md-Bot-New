import gifted from "gifted-btns";
import { Module } from "../../lib/plugins.js";
import { manager } from "../../lib/client.js";
import config from "../../config.js";

// ====== CONFIG ======
const WA_CHANNEL_URL =
  process.env.WA_CHANNEL_LINK ||
  "https://whatsapp.com/channel/0029VbDLv0h1dAw6SRSiPr30";
// ====================

function normalizePhone(raw = "") {
  let digits = String(raw || "").replace(/\D+/g, "");
  // 11-digit BD local number like 018xxxxxxxx -> 88018xxxxxxxx
  if (digits.length === 11 && digits.startsWith("01")) {
    digits = `88${digits}`;
  }
  return digits;
}

function formatPairCode(rawCode = "") {
  const clean = String(rawCode || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (!clean) return "";
  return clean.match(/.{1,4}/g)?.join("-") || clean;
}

const pairingInFlight = new Set();

async function resolvePairingSocket(sid, startedSock, timeoutMs = 15_000) {
  let sock = startedSock || manager.sessions?.get?.(sid)?.sock;
  if (sock && typeof sock.requestPairingCode === "function") {
    return sock;
  }

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    sock = manager.sessions?.get?.(sid)?.sock;
    if (sock && typeof sock.requestPairingCode === "function") {
      return sock;
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  throw new Error("Pairing socket is not ready");
}

async function waitForPairingTransport(sock, timeoutMs = 30_000) {
  if (sock?.ws?.readyState === 1) return;

  if (!sock?.ws?.on) {
    throw new Error("Pairing WebSocket is not available");
  }

  await new Promise((resolve, reject) => {
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      sock.ws.removeListener?.("open", onOpen);
      sock.ws.removeListener?.("error", onError);
      sock.ws.removeListener?.("close", onClose);
    };
    const onOpen = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Pairing WebSocket failed before becoming ready"));
    };
    const onClose = () => {
      cleanup();
      reject(new Error("Pairing WebSocket closed before code generation"));
    };

    timer = setTimeout(() => {
      cleanup();
      reject(new Error("Timed out waiting for pairing server connection"));
    }, timeoutMs);
    sock.ws.on("open", onOpen);
    sock.ws.on("error", onError);
    sock.ws.on("close", onClose);

    // The socket may have opened between the initial check and listener setup.
    if (sock.ws?.readyState === 1) {
      onOpen();
    }
  });
}

async function requestCodeWithRetry(sock, phone) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await waitForPairingTransport(sock);
      if (sock.user?.id) {
        throw new Error("This session is already linked to WhatsApp");
      }
      const code = await sock.requestPairingCode(phone);
      const formatted = formatPairCode(code);
      if (formatted) return formatted;
      throw new Error("WhatsApp returned an empty pairing code");
    } catch (err) {
      lastErr = err;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 2_000));
    }
  }
  throw lastErr || new Error("Failed to request pairing code");
}

async function sendPairCard(message, phone, pairCode) {
  const { sendButtons } = gifted;
  const sock = message.client || message.conn;
  const targetJid =
    message.jid || message.key?.remoteJid || message.chat || message.from;

  const boxText = `
*╭─── ✧ ᴡʜᴀᴛsᴀᴘᴘ ᴘᴀɪʀ ✧ ───╮*
*│ 📱 ɴᴜᴍʙᴇʀ :* +${phone}
*│ 🔑 ᴘᴀɪʀ   :* \`${pairCode}\`
*│ 📂 sᴇssɪᴏɴ :* ${phone}
*│ 🔄 ᴀᴜᴛᴏ   :* Group & Channel Join Active
*╰─────────── 𓋜 ───────────╯*

*WhatsApp → Linked Devices → Link with phone number* এ গিয়ে কোডটি দিন। লিংক হলে অটো জয়েন ও কমান্ড চালু হবে।
`;

  try {
    return await sendButtons(sock, targetJid, {
      title: "🔗 WhatsApp Pairing Code",
      text: boxText,
      footer: "Powered by Fahim Bbz 🤧❤️‍🩹",
      buttons: [
        {
          name: "cta_copy",
          buttonParamsJson: JSON.stringify({
            display_text: "📋 Copy Pair Code",
            copy_code: pairCode,
          }),
        },
        {
          name: "cta_url",
          buttonParamsJson: JSON.stringify({
            display_text: "📢 View Channel",
            url: WA_CHANNEL_URL,
          }),
        },
      ],
    });
  } catch (err) {
    console.warn("[PAIR] sendButtons fallback:", err?.message || err);
    return await sock.sendMessage(targetJid, {
      text: `${boxText}\n📢 *Channel:* ${WA_CHANNEL_URL}\n_Powered by Fahim Bbz 🤧❤️‍🩹_`,
    });
  }
}

Module({
  command: "pair",
  aliases: ["wppair", "paircode", "linkwp"],
  package: "general",
  description: "Generate real WhatsApp pairing code using SessionManager",
})(async (message, match) => {
  const sock = message.client || message.conn;
  const targetJid =
    message.jid || message.key?.remoteJid || message.chat || message.from;
  const prefix = config.prefix || ".";
  let ownsPairingLock = false;

  try {
    if (!match) {
      return await sock.sendMessage(targetJid, {
        text: `❌ *নম্বর দিন!*\n\nব্যবহার:\n\`${prefix}pair +8801XXXXXXXXX\``,
      });
    }

    const phone = normalizePhone(match);
    if (!/^[0-9]{10,15}$/.test(phone)) {
      return await sock.sendMessage(targetJid, {
        text: `⚠️ *সঠিক ফোন নম্বর দিন!* (Country code সহ)\nউদাহরণ: \`${prefix}pair +8801843113523\``,
      });
    }

    if (pairingInFlight.has(phone)) {
      return await sock.sendMessage(targetJid, {
        text: "⏳ এই নম্বরের জন্য pairing code ইতিমধ্যে তৈরি হচ্ছে। আগের code-টি আসা পর্যন্ত অপেক্ষা করুন।",
      });
    }

    pairingInFlight.add(phone);
    ownsPairingLock = true;
    await message.react("⌛");

    const sid = phone;
    const startedSock = await manager.start(sid);
    const pairSock = await resolvePairingSocket(sid, startedSock);
    const pairCode = await requestCodeWithRetry(pairSock, phone);

    await sendPairCard(message, phone, pairCode);
    await message.react("✅");
  } catch (err) {
    console.error("❌ Pair command error:", err);
    await message.react("❌");
    await sock.sendMessage(targetJid, {
      text: `❌ *Pair Error:* ${err?.message || err}`,
    });
  } finally {
    if (ownsPairingLock) pairingInFlight.delete(normalizePhone(match));
  }
});

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Module } from "../../lib/plugins.js";
import { getTheme } from "../../Themes/themes.js";
import { db } from "../../lib/client.js";

const theme = getTheme();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Candidate paths for local tagall.mp4
const CANDIDATE_VIDEO_PATHS = [
  path.join(__dirname, "bin", "tagall.mp4"),
  path.join(__dirname, "..", "bin", "tagall.mp4"),
  path.join(process.cwd(), "bin", "tagall.mp4"),
];

// Direct .mp4 video URL fallback
const TAGALL_VIDEO_URL = "https://files.catbox.moe/lcuts8.mp4";

// Default ON (toggle with `.tagvideo on` / `.tagvideo off`)
const memoryTagVideoState = new Map();

function getTagVideoEnabled(key) {
  try {
    if (db && typeof db.get === "function") {
      const val = db.get(key, "tagall_video", true);
      if (typeof val === "boolean") return val;
    }
  } catch (_) {}
  if (memoryTagVideoState.has(key)) {
    return memoryTagVideoState.get(key) === true;
  }
  return true;
}

function setTagVideoEnabled(key, enabled) {
  memoryTagVideoState.set(key, Boolean(enabled));
  try {
    if (db && typeof db.set === "function") {
      db.set(key, "tagall_video", Boolean(enabled));
    }
  } catch (_) {}
}

function resolveLocalVideoPath() {
  for (const candidate of CANDIDATE_VIDEO_PATHS) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).size > 0) {
        return candidate;
      }
    } catch (_) {}
  }
  return null;
}

function getTagVideoSource() {
  const localPath = resolveLocalVideoPath();
  if (localPath) {
    return {
      type: "buffer",
      data: fs.readFileSync(localPath),
      source: localPath,
    };
  }
  if (TAGALL_VIDEO_URL && TAGALL_VIDEO_URL.trim().startsWith("http")) {
    return {
      type: "url",
      data: { url: TAGALL_VIDEO_URL.trim() },
      source: TAGALL_VIDEO_URL.trim(),
    };
  }
  return null;
}

function buildRandomTagText(
  styleIndex,
  { groupName, totalMembers, msgText, participants, getEmoji },
) {
  const admins = participants.filter(
    (p) => p.admin === "admin" || p.admin === "superadmin",
  );
  const others = participants.filter((p) => !admins.includes(p));
  const listTargets = others.length ? others : participants;

  switch (styleIndex) {
    // Style 0: Original style (kept untouched)
    case 0: {
      let text = `*▢ GROUP : ${groupName}*\n*▢ MEMBERS : ${totalMembers}*\n*▢ MESSAGE : ${msgText}*\n\n╭┈─「 ɦเ αℓℓ ƒɾเεɳ∂ร 🥰 」┈❍\n`;
      for (const p of listTargets) {
        text += `│${getEmoji()} ᩧ𝆺ྀི𝅥 @${p.id.split("@")[0]}\n`;
      }
      text += `╰────────────❍`;
      return text;
    }

    // Style 1: Thin clean box with 𓋜
    case 1: {
      let text = `┌─ ✧ ${groupName} 𓋜\n│ 👥 ᴍᴇᴍʙᴇʀs : ${totalMembers}\n│ 💬 ᴍsɢ     : ${msgText}\n└──────────𓋜\n\n`;
      for (const p of listTargets) {
        text += `│ 𓋜 @${p.id.split("@")[0]}\n`;
      }
      text += `╰──────────𓋜`;
      return text;
    }

    // Style 2: Minimalist bracket style with 𓋜
    case 2: {
      let text = `✦ ${groupName} 𓋜\n• Total : ${totalMembers}\n• Note  : ${msgText}\n\n`;
      for (const p of listTargets) {
        text += `  𓋜 ▸ @${p.id.split("@")[0]}\n`;
      }
      text += `\n┈┈┈┈┈┈┈┈┈┈┈┈┈𓋜`;
      return text;
    }

    // Style 3: Sleek double-line header with 𓋜
    case 3:
    default: {
      let text = `╔═ ${groupName} 𓋜\n║ ᴍᴇᴍʙᴇʀs : ${totalMembers}\n║ ᴍᴇssᴀɢᴇ : ${msgText}\n╚════════════𓋜\n\n`;
      for (const p of listTargets) {
        text += `𓋜  @${p.id.split("@")[0]}\n`;
      }
      return text.trim();
    }
  }
}

Module({
  command: "tagvideo",
  package: "group",
  description: "Toggle video attachment on tagall (on/off)",
})(async (m, text) => {
  const key = m.isGroup ? m.from : m.botnum || "global";
  const arg = (text || "").trim().toLowerCase();

  if (arg === "on") {
    setTagVideoEnabled(key, true);
    return m.sendreply("✅ *Tagall video* is now *ON* 𓋜");
  }

  if (arg === "off") {
    setTagVideoEnabled(key, false);
    return m.sendreply("❌ *Tagall video* is now *OFF* 𓋜");
  }

  const current = getTagVideoEnabled(key);
  const foundLocal = resolveLocalVideoPath();
  return m.sendreply(
    `🎬 *Tagall Video Status:* ${current ? "*ON* (Default)" : "*OFF*"}\n📁 *Local Video:* ${foundLocal ? "✅ Found" : "❌ Using URL Fallback"}\n\nUse:\n• \`.tagvideo on\`\n• \`.tagvideo off\``,
  );
});

Module({
  command: "tagall",
  package: "group",
  description: "Tag all group members with custom style",
})(async (m, text) => {
  if (!m.isGroup) return m.send(theme.isGroup);
  await m.loadGroupInfo();
  try {
    const conn = m.conn;
    const from = m.from;
    const groupMetadata = await conn.groupMetadata(from);
    const participants = groupMetadata?.participants || [];
    const groupName = groupMetadata?.subject || "Unknown Group";
    const totalMembers = participants.length;
    if (totalMembers === 0)
      return m.sendreply("❌ No members found in this group.");
    const msgText = text?.trim() || "ATTENTION EVERYONE";
    const emojis = [
      "⚡",
      "✨",
      "🎖️",
      "💎",
      "🐸",
      "💗",
      "❤‍🩹",
      "👻",
      "🌟",
      "🪄",
      "🎋",
      "🪼",
      "🍿",
      "👀",
      "👑",
      "🦋",
      "🐋",
      "🌻",
      "🌸",
      "🔥",
      "🍉",
      "🍧",
      "🍨",
      "🍦",
      "🧃",
      "🪀",
      "🎾",
      "🪇",
      "🎲",
      "🎡",
      "🧸",
      "🎀",
      "🎈",
      "🩵",
      "♥️",
      "🚩",
      "🏳️‍🌈",
      "🏖️",
      "🔪",
      "🎏",
      "🫐",
      "🍓",
      "💋",
      "🍄",
      "🎐",
      "🍇",
      "🐍",
      "🪻",
      "🪸",
      "💀",
    ];
    const getEmoji = () => emojis[Math.floor(Math.random() * emojis.length)];

    const styleIndex = Math.floor(Math.random() * 4);
    const tagText = buildRandomTagText(styleIndex, {
      groupName,
      totalMembers,
      msgText,
      participants,
      getEmoji,
    });

    const mentions = participants.map((p) => p.id);
    const videoEnabled = getTagVideoEnabled(from);
    const mediaInfo = videoEnabled ? getTagVideoSource() : null;

    if (mediaInfo) {
      try {
        await conn.sendMessage(
          from,
          {
            video: mediaInfo.data,
            mimetype: "video/mp4",
            gifPlayback: true,
            caption: tagText,
            mentions,
          },
          { quoted: m.raw },
        );
        return;
      } catch (videoErr) {
        console.error(
          `[tagall] video send failed (${mediaInfo.source}):`,
          videoErr?.message || videoErr,
        );
      }
    }

    await conn.sendMessage(
      from,
      {
        text: tagText,
        mentions,
      },
      { quoted: m.raw },
    );
  } catch (err) {
    console.error("[tagall] error:", err);
    await conn.sendMessage(
      m.from,
      {
        text: `❌ Tagall failed: ${err?.message || err}`,
      },
      { quoted: m.raw },
    );
  }
});

Module({
  command: "admin",
  package: "group",
  description: "Tag all group admins",
})(async (m, text) => {
  await m.loadGroupInfo(m.from);
  if (!m.isGroup) return m.send(theme.isGroup);

  try {
    const conn = m.conn;
    const from = m.from;
    const groupMetadata = await conn.groupMetadata(from);
    const participants = groupMetadata.participants;
    const groupName = groupMetadata.subject || "Unknown Group";

    // Filter only admins and super admins
    const admins = participants.filter(
      (p) => p.admin === "admin" || p.admin === "superadmin",
    );
    const totalAdmins = admins.length;

    if (totalAdmins === 0) {
      return await m.sendReply("❌ No admins found in this group.");
    }

    const msgText = text?.trim() || "ATTENTION ADMINS";

    const emojis = [
      "⚡",
      "✨",
      "🎖️",
      "💎",
      "🔱",
      "💗",
      "❤‍🩹",
      "👻",
      "🌟",
      "🪄",
      "🎋",
      "🪼",
      "🍿",
      "👀",
      "👑",
      "🦋",
      "🐋",
      "🌻",
      "🌸",
      "🔥",
      "🍉",
      "🍧",
      "🍨",
      "🍦",
      "🧃",
      "🪀",
      "🎾",
      "🪇",
      "??",
      "🎡",
      "🧸",
      "🎀",
      "🎈",
      "🩵",
      "♥️",
      "🚩",
      "🏳️‍🌈",
      "🏖️",
      "🔪",
      "🎏",
      "🫐",
      "🍓",
      "💋",
      "🍄",
      "🎐",
      "🍇",
      "🐍",
      "🪻",
      "🪸",
      "💀",
    ];

    const getEmoji = () => emojis[Math.floor(Math.random() * emojis.length)];

    let tagText = `*▢ GROUP : ${groupName}*\n*▢ ADMINS : ${totalAdmins}*\n*▢ MESSAGE : ${msgText}*\n\n╭┈─「 αℓℓ α∂ɱเɳร 👑 」┈❍\n`;

    for (const admin of admins) {
      const role = admin.admin === "superadmin" ? "🌟" : "👮";
      tagText += `│${getEmoji()} @${admin.id.split("@")[0]}\n`;
    }

    tagText += "╰────────────❍";

    const mentions = admins.map((a) => a.id);

    await conn.sendMessage(
      from,
      {
        text: tagText,
        mentions,
      },
      { quoted: m.raw },
    );
  } catch (err) {
    console.error("admin tag error:", err);
    await m.sendReply("❌ An error occurred while tagging admins.");
  }
});

Module({
  command: "rtag",
  package: "group",
  description: "Tag random members",
})(async (m, text) => {
  if (!m.isGroup) return m.send(theme.isGroup);

  await m.loadGroupInfo();

  try {
    const count = parseInt(text) || 5;
    const participants = m.groupParticipants;

    // Shuffle and pick random members
    const shuffled = participants.sort(() => 0.5 - Math.random());
    const selected = shuffled.slice(0, Math.min(count, participants.length));

    let tagText = `🎲 *Random ${count} Members*\n\n`;
    const mentions = [];

    for (const p of selected) {
      tagText += `✨ @${p.id.split("@")[0]}\n`;
      mentions.push(p.id);
    }

    await m.send({ text: tagText, mentions });
  } catch (err) {
    await m.reply("❌ Error: " + err.message);
  }
});

Module({
  command: "hidetag",
  package: "group",
  description: "Tag all without showing names",
})(async (m, text) => {
  if (!m.isGroup) return m.send(theme.isGroup);

  await m.loadGroupInfo();

  if (!m.isAdmin && !m.isFromMe) return m.send(theme.isAdmin);

  try {
    const message = text || "📢 Everyone has been tagged!";
    const mentions = m.groupParticipants.map((p) => p.id);

    await m.send({ text: message, mentions });
    await m.react("👻");
  } catch (err) {
    await m.reply("❌ Error: " + err.message);
  }
});
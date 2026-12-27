// plugins/<folder>/antigroupstatus.js
// ─────────────────────────────────────────────────────────────────────────────
//  ANTI GROUP STATUS — kew group e "Group status" (group icon er sobuj ring) post korle
//  instant delete kore, tarpor mode onujayi warn / kick kore.
//
//  .antigroupstatus warn      → delete + warn message
//  .antigroupstatus kick      → delete + instant kick
//  .antigroupstatus delete    → shudhu delete (+ choto nishedh message)
//  .antigroupstatus off       → bondho
//  .antigroupstatus debug on|off → console e dekhabe kon status ashche (shomossa hole log pathan)
//
//  KEN AGER CODE KAJ KORTO NA:
//   1) WhatsApp group status ashe "status" namer alada stanza hishebe, normal message hishebe na.
//      Baileys (v7 rc) oi stanza fele dey, tai plugin ei status ta dekhtei pay na.
//      → ekhon plugin nijei socket theke oi stanza dhore (CB:status) ar Baileys er hoye ack-o dey.
//   2) Normal `sendMessage({delete})` group status e kaj kore na (ack pay kintu phone theke mochhe na).
//      Group status delete korte revoke message e `meta` node (is_group_status) ar edit="8" lagে.
//      → ekhon sheta-i kora hoy.
//
//  Bot ke group admin hote hobe. Admin ra post korle kichu hoy na (EXEMPT_ADMINS = false dile admin-o dhora porbe).
// ─────────────────────────────────────────────────────────────────────────────
import fs from "fs";
import path from "path";
import { Module } from "../../lib/plugins.js";
import { db } from "../../lib/client.js";
import { getTheme } from "../../Themes/themes.js";

const theme = getTheme();

// ── SETTINGS ─────────────────────────────────────────────────────────────────
const EXEMPT_ADMINS = true; // group admin ra post korle ignore
const SEND_ACK = true; // Baileys nijer ack na dile, ei plugin ack dey (na dile ~50 min por connection kete jay)
const VALID_MODES = ["kick", "delete", "warn"];
// ─────────────────────────────────────────────────────────────────────────────

const modeKey = (g) => `antigroupstatus:mode:${g}`;
const lockKey = (g) => `antigroupstatus:lock:${g}`;

// ── MODE STORAGE (db + file; file thakle restart er por prothom status-e-o kaj kore) ──
const DATA_DIR = process.env.AGS_DATA_DIR || path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "antigroupstatus.json");
let modes = {};
try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  modes = JSON.parse(fs.readFileSync(FILE, "utf8")) || {};
} catch {}
let saveTimer = null;
function saveModes() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(FILE, JSON.stringify(modes, null, 2)); } catch {}
  }, 300);
}

let NS = null; // db namespace (botnum) — shesh message theke mone rakhi
const rememberNs = (m) => { if (m?.botnum) NS = m.botnum; };

function getMode(message) {
  rememberNs(message);
  const fromDb = String(db.get(message.botnum, modeKey(message.from), "off") || "off").toLowerCase();
  const mode = VALID_MODES.includes(fromDb) ? fromDb : "off";
  if (modes[message.from] !== mode) { // file er sathe mila
    if (mode === "off") delete modes[message.from]; else modes[message.from] = mode;
    saveModes();
  }
  return mode;
}
function setMode(message, mode) {
  rememberNs(message);
  db.setHot(message.botnum, modeKey(message.from), mode);
  if (mode === "off") delete modes[message.from]; else modes[message.from] = mode;
  saveModes();
}
const setLockUntil = (m, ts) => { try { db.setHot(m.botnum, lockKey(m.from), ts); } catch {} };

let DEBUG = false;
const dbg = (...a) => { if (DEBUG) console.log("[ags:debug]", ...a); };

// ── JID helpers ──────────────────────────────────────────────────────────────
const normJid = (j) => String(j || "").split(":")[0].split("@")[0];
const getSocket = (m) => m?.client || m?.conn || m?.sock || null;
const ownIds = (sock) => [sock?.user?.id, sock?.user?.lid].filter(Boolean).map(normJid);

async function groupInfo(sock, groupJid, userJids) {
  try {
    const meta = await sock.groupMetadata(groupJid);
    const ids = ownIds(sock);
    const mk = (p) => [p.id, p.jid, p.lid, p.phoneNumber].filter(Boolean).map(normJid);
    const me = (meta.participants || []).find((p) => mk(p).some((x) => ids.includes(x)));
    const want = userJids.filter(Boolean).map(normJid);
    const user = (meta.participants || []).find((p) => mk(p).some((x) => want.includes(x)));
    return {
      botAdmin: me ? !!me.admin : null,
      userAdmin: user ? !!user.admin : false,
      userPn: user?.phoneNumber || (String(user?.jid || user?.id || "").endsWith("@s.whatsapp.net") ? user?.jid || user?.id : null),
    };
  } catch (e) {
    return { botAdmin: null, userAdmin: false, userPn: null };
  }
}

// ── REVOKE (group status delete — meta node + edit=8) ─────────────────────────
let _bail = null;
async function baileys() {
  if (!_bail) {
    for (const m of ["@whiskeysockets/baileys", "baileys", "@adiwajshing/baileys"]) {
      try { _bail = await import(m); break; } catch {}
    }
  }
  return _bail?.default?.proto ? _bail.default : _bail;
}

async function revokeGroupStatus(sock, groupJid, id, authorJid, isOwn) {
  const B = await baileys();
  if (!B?.generateWAMessageFromContent || !B?.proto) throw new Error("baileys import failed");
  const revoke = {
    protocolMessage: {
      key: { remoteJid: groupJid, id, fromMe: Boolean(isOwn), participant: authorJid },
      type: B.proto.Message.ProtocolMessage.Type.REVOKE,
    },
  };
  const msg = B.generateWAMessageFromContent(groupJid, revoke, { userJid: sock.user?.id });
  await sock.relayMessage(groupJid, msg.message, {
    messageId: msg.key.id,
    additionalAttributes: { edit: isOwn ? "7" : "8" }, // 8 = admin onyer ta mochhe
    additionalNodes: [{ tag: "meta", attrs: { is_group_status: "true", origin: "group_status" } }],
  });
}
async function revokeWithRetry(sock, groupJid, id, authorJid, isOwn) {
  for (let i = 0; i < 3; i++) {
    try {
      await revokeGroupStatus(sock, groupJid, id, authorJid, isOwn);
      console.log("[antigroupstatus] group status deleted:", id, groupJid);
      return true;
    } catch (e) {
      console.error(`[antigroupstatus] delete try ${i + 1} failed:`, e?.message || e);
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
  return false;
}

// ── PUNISH (mode onujayi) ────────────────────────────────────────────────────
const sendText = (sock, jid, text, mentions) =>
  sock.sendMessage(jid, { text, ...(mentions?.length ? { mentions } : {}) }).catch(() => {});

async function punish(sock, mode, groupJid, senderJids, pn, ctx = {}) {
  // jake mention/kick korbo: phone jid thakle seta, nahole LID
  const target = pn || senderJids.find((j) => String(j).endsWith("@s.whatsapp.net")) || senderJids[0];
  if (!target) return;
  const num = normJid(target);

  if (mode === "delete") {
    return sendText(sock, groupJid, `🚫 @${num}, group-e status/story post kora nishiddho!`, [target]);
  }
  if (mode === "warn") {
    if (ctx.message) setLockUntil(ctx.message, Date.now() + 60 * 1000);
    return sendText(sock, groupJid, `⚠️ @${num}, group-e status/story post korben na! (Warned)`, [target]);
  }
  if (mode === "kick") {
    await sendText(sock, groupJid, `🚫 @${num}, group-e status deyar karone kick kora holo!`, [target]);
    const tries = [...new Set([target, ...senderJids])];
    for (const j of tries) {
      try {
        await sock.groupParticipantsUpdate(groupJid, [j], "remove");
        return;
      } catch (e) {
        console.error("[antigroupstatus] kick failed:", e?.message || e);
      }
    }
  }
}

// ── 1) RAW "status" STANZA (Baileys jeta ignore kore) ─────────────────────────
const handled = new Set(); // ek-i status duibar na
const seenOnce = (id) => {
  if (!id) return false;
  if (handled.has(id)) return true;
  handled.add(id);
  if (handled.size > 500) handled.delete(handled.values().next().value);
  return false;
};
const hooked = new WeakSet();
const warnedNoAdmin = new Set();
let hookWarned = false;

async function onStatusStanza(sock, node, libHandles) {
  const a = node?.attrs || {};
  const from = a.from;
  dbg("status stanza", { from, type: a.type, id: a.id, participant: a.participant, pn: a.participant_pn });

  // Baileys na dile amra ack dei (na dile server ~50 min por connection kete dey)
  if (SEND_ACK && !libHandles && a.id && from) {
    try {
      await sock.sendNode({
        tag: "ack",
        attrs: {
          id: a.id,
          to: from,
          class: "status",
          ...(a.type ? { type: a.type } : {}),
          ...(a.participant ? { participant: a.participant } : {}),
        },
      });
    } catch (e) {
      dbg("ack failed", e?.message);
    }
  }

  if (/react/i.test(String(a.type || ""))) return; // status e reaction — post na
  // shudhu GROUP status (contact status na)
  if (!from || !String(from).endsWith("@g.us")) return;
  const mode = modes[from] || "off";
  if (mode === "off") return;
  if (seenOnce(a.id)) return;

  const author = a.participant || a.participant_pn;
  const authorIds = [a.participant, a.participant_pn].filter(Boolean);
  const own = ownIds(sock).some((x) => authorIds.map(normJid).includes(x));

  const info = await groupInfo(sock, from, authorIds);
  if (EXEMPT_ADMINS && !own && info.userAdmin) return dbg("admin post, skip");
  if (info.botAdmin === false) {
    if (!warnedNoAdmin.has(from)) {
      warnedNoAdmin.add(from);
      console.error("[antigroupstatus] bot group admin na:", from);
      await sendText(sock, from, "⚠️ Anti Group Status: ami *admin na*, tai status delete korte parchi na. Amake admin korun.");
    }
    return;
  }

  const ok = await revokeWithRetry(sock, from, a.id, author, own);
  console.log("[antigroupstatus] group status →", ok ? "deleted" : "DELETE FAILED", "| mode:", mode, "| by:", normJid(author));
  await punish(sock, mode, from, authorIds, info.userPn);
}

function ensureHook(sock) {
  if (!sock || hooked.has(sock)) return;
  if (typeof sock.ws?.on !== "function") {
    if (!hookWarned) { hookWarned = true; console.error("[antigroupstatus] sock.ws.on nei — raw status dhora jabe na"); }
    return;
  }
  hooked.add(sock);
  const libHandles = (sock.ws.listenerCount?.("CB:status") || 0) > 0;
  sock.ws.on("CB:status", (node) => {
    onStatusStanza(sock, node, libHandles).catch((e) => console.error("[antigroupstatus] stanza error:", e?.message || e));
  });
  console.log("[antigroupstatus] status hook chalu", libHandles ? "(Baileys nijei ack dey)" : "(ack plugin dibe)");
}

// ── 2) NORMAL MESSAGE PATH (jodi Baileys fork status ta message hishebe dey) ────
function unwrapMessageContent(msg) {
  let cur = msg;
  const seen = new Set();
  while (cur && typeof cur === "object" && !seen.has(cur)) {
    seen.add(cur);
    const inner =
      cur.ephemeralMessage?.message || cur.viewOnceMessage?.message || cur.viewOnceMessageV2?.message ||
      cur.viewOnceMessageV2Extension?.message || cur.documentWithCaptionMessage?.message ||
      cur.editedMessage?.message || cur.associatedChildMessage?.message ||
      cur.groupStatusMessageV2?.message || cur.groupStatusMessage?.message;
    if (!inner) break;
    cur = inner;
  }
  return cur || {};
}
function roots(message) {
  const list = [message?.raw?.message, message?.raw, message?.content, message?.message, message?.data?.message, message?.msg]
    .filter((x) => x && typeof x === "object");
  return list.filter((x, i) => list.indexOf(x) === i);
}
function deepHasStatusKey(obj, depth = 0, seen = new Set()) {
  if (!obj || typeof obj !== "object" || depth > 8 || seen.has(obj)) return false;
  if (obj instanceof Uint8Array) return false;
  seen.add(obj);
  let n = 0;
  for (const k of Object.keys(obj)) {
    if (++n > 60) break;
    if (k === "quotedMessage") continue; // reply te je message quote kora hoy tar bhitor dekhbo na
    const v = obj[k];
    if (/groupstatus/i.test(k) && !/mention/i.test(k)) {
      if (/^isgroupstatus$/i.test(k)) { if (v === true) return true; }
      else if (v) return true;
    }
    if (v && typeof v === "object" && deepHasStatusKey(v, depth + 1, seen)) return true;
  }
  return false;
}
// Reaction ba Reply (kono message quote kora) → eta status post na, status e *reaction/reply* deya
function isReactionOrReply(message) {
  for (const r of roots(message)) {
    const c = unwrapMessageContent(r.message && typeof r.message === "object" ? r.message : r);
    if (!c || typeof c !== "object") continue;
    if (c.reactionMessage || c.encReactionMessage || c.pollUpdateMessage) return true;
    for (const k of Object.keys(c)) {
      const ci = c[k]?.contextInfo;
      if (ci && (ci.quotedMessage || ci.stanzaId)) return true;
    }
  }
  const t = `${message?.type || ""} ${message?.mtype || ""}`.toLowerCase();
  return /reaction/.test(t);
}
function isGroupStatusMessage(message) {
  if (isReactionOrReply(message)) return false;
  const type = `${message?.type || ""} ${message?.mtype || ""}`.toLowerCase();
  if (type.includes("groupstatus") && !type.includes("mention")) return true;
  return roots(message).some((r) => deepHasStatusKey(r));
}

Module({
  on: "message",
  package: "group",
  description: "Instantly handle group status messages",
})(async (message) => {
  try {
    const sock = getSocket(message);
    ensureHook(sock); // notun connection (reconnect) hole hook abar lagay
    if (!message?.isGroup) return;

    const mode = getMode(message);
    if (DEBUG) {
      const rc = unwrapMessageContent(roots(message)[0] || {});
      dbg("message", { from: message.from, mode, type: message.type || message.mtype, keys: Object.keys(rc).slice(0, 8), status: isGroupStatusMessage(message) });
    }
    if (mode === "off") return;
    if (!isGroupStatusMessage(message)) return;

    const key = message?.key || message?.raw?.key;
    if (!key?.id || seenOnce(key.id)) return;

    const own = message.isFromMe === true || message.isfromMe === true || key.fromMe === true;
    await message.loadGroupInfo?.();
    if (EXEMPT_ADMINS && !own && message.isAdmin) return;
    if (!message.isBotAdmin) {
      if (!warnedNoAdmin.has(message.from)) {
        warnedNoAdmin.add(message.from);
        await message.send("⚠️ Anti Group Status: ami *admin na*, tai status delete korte parchi na. Amake admin korun.").catch(() => {});
      }
      return;
    }

    const senderJid = message.sender || message.participant || key.participant || message.from;
    const groupJid = message.from;
    const ok = await revokeWithRetry(sock, groupJid, key.id, key.participant || senderJid, own);
    console.log("[antigroupstatus] group status (message) →", ok ? "deleted" : "DELETE FAILED", "| mode:", mode);
    await punish(sock, mode, groupJid, [senderJid], null, { message });
  } catch (e) {
    console.error("AntiGroupStatus Event Error:", e);
  }
});

// ═════════════ COMMAND ═════════════
Module({
  command: "antigroupstatus",
  aliases: ["antigruopstatus", "antigcstatus", "ags", "nogroupstatus"],
  package: "group",
  description: "Group status post dhore delete / warn / kick kore",
})(async (message, match) => {
  if (!message.isGroup) return message.send(theme.isGroup);
  await message.loadGroupInfo?.();
  if (!message.isAdmin && !message.isFromMe && !message.isfromMe) return message.send(theme.isAdmin);
  if (!message.isBotAdmin) return message.send(theme.isBotAdmin);

  ensureHook(getSocket(message));
  const prefix = message.prefix || ".";
  const rawArg = String(match || "").trim().toLowerCase();
  const [a1, a2] = rawArg.split(/\s+/);

  if (a1 === "debug") {
    DEBUG = a2 === "on" ? true : a2 === "off" ? false : !DEBUG;
    return message.send(
      DEBUG
        ? "🔎 *Debug ON* — ekhon console e `[ags:debug]` log ashbe. Kono non-admin ke group status post korte bolun, tarpor oi line gulo pathan."
        : "🔎 Debug OFF",
    );
  }

  const current = getMode(message);
  const normalised =
    ["on", "enable", "enabled", "activate"].includes(rawArg) ? "warn"
      : ["disable", "disabled", "deactivate", "false", "0", "no", "stop"].includes(rawArg) ? "off"
        : rawArg;

  if (!normalised || !["off", ...VALID_MODES].includes(normalised)) {
    const modeLabel = current === "warn" ? "WARN ⚠️" : current === "kick" ? "KICK 🚫" : current === "delete" ? "DELETE 🗑️" : "OFF ❌";
    return message.send(
      `╭─❏ 「 ANTIGROUPSTATUS 」\n` +
        `│ Status: *${modeLabel}*\n` +
        `│ Admin exempt: *${EXEMPT_ADMINS ? "Yes" : "No"}*\n` +
        `│\n` +
        `│ Kew group e status post korle\n` +
        `│ instant delete kore, tarpor mode onujayi.\n` +
        `│\n` +
        `│ Usage:\n` +
        `│ *${prefix}antigroupstatus warn* → delete + warn\n` +
        `│ *${prefix}antigroupstatus kick* → delete + instant kick\n` +
        `│ *${prefix}antigroupstatus delete* → shudhu delete\n` +
        `│ *${prefix}antigroupstatus off* → disable\n` +
        `╰───────────────\n` +
        `> © Powered by Fahim Bot`,
    );
  }

  setMode(message, normalised);
  const desc =
    normalised === "off"
      ? "Anti-Group Status *DISABLED ❌*\n│ Group status ekhon allowed."
      : normalised === "warn"
        ? "Anti-Group Status set to *WARN ⚠️*\n│ Status delete + sender ke warn."
        : normalised === "kick"
          ? "Anti-Group Status set to *KICK 🚫*\n│ Status dile delete + instant kick."
          : "Anti-Group Status set to *DELETE 🗑️*\n│ Shudhu status delete.";
  return message.send(`╭─❏ 「 ANTIGROUPSTATUS 」\n│ ${desc}\n╰───────────────`);
});
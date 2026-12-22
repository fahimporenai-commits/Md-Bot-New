// plugins/<folder>/clear.js
// ─────────────────────────────────────────────────────────────────────────────
//  .clear → group er message sob ek shathe delete (kono success message nei)
//     bot admin na   → shudhu bot er nijer message delete
//     bot admin hole → sobar message delete
//  (shudhu group admin / bot owner use korte pare)
//
//  Note: WhatsApp purano history dey na. Bot online thaka obosthay ja dekhse
//  (last KEEP_KEYS ta) shudhu oitai mochhe.
// ─────────────────────────────────────────────────────────────────────────────
import { Module } from "../../lib/plugins.js";
import { getTheme } from "../../Themes/themes.js";

const theme = getTheme();

const KEEP_KEYS = 500; // group-e koyta message mone rakhbe
const SPACING_MS = 300; // duita delete er majhe gap (ban er jhuki komate)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getSock = (m) => m?.client || m?.conn || m?.sock || null;

const recent = new Map(); // group -> [key]
function remember(g, key) {
  if (!g || !String(g).endsWith("@g.us") || !key?.id) return;
  let a = recent.get(g);
  if (!a) recent.set(g, (a = []));
  if (a.some((k) => k.id === key.id)) return;
  a.push({ remoteJid: g, id: key.id, fromMe: !!key.fromMe, ...(key.participant ? { participant: key.participant } : {}) });
  if (a.length > KEEP_KEYS) a.shift();
}

// socket theke shob message (bot er nijer pathano shoho) dhore rakhi
const hooked = new WeakSet();
function hook(sock) {
  if (!sock?.ev?.on || hooked.has(sock)) return;
  hooked.add(sock);
  sock.ev.on("messages.upsert", ({ messages }) => {
    for (const m of messages || []) {
      if (m?.message?.protocolMessage) continue; // delete/edit notice
      remember(m?.key?.remoteJid, m?.key);
    }
  });
}

Module({
  on: "message",
  package: "group",
  description: "Remember messages for .clear",
})(async (message) => {
  try {
    hook(getSock(message));
    if (message?.isGroup) remember(message.from, message.key || message.raw?.key);
  } catch {}
});

Module({
  command: "clear",
  aliases: ["cleargc", "wipe", "clearchat"],
  package: "group",
  description: "Group er message sob delete kore",
})(async (message) => {
  if (!message.isGroup) return message.send(theme.isGroup);
  await message.loadGroupInfo?.();
  const owner = message.isFromMe || message.isfromMe;
  if (!message.isAdmin && !owner) return message.send(theme.isAdmin);

  const sock = getSock(message);
  hook(sock);
  const g = message.from;
  const botAdmin = !!message.isBotAdmin;

  // ei command message-ta-o list e dhukiye nei
  remember(g, message.key || message.raw?.key);

  const list = (recent.get(g) || []).filter((k) => botAdmin || k.fromMe);
  recent.set(g, (recent.get(g) || []).filter((k) => !list.includes(k)));

  for (const k of list.slice().reverse()) { // notun theke purano
    try { await sock.sendMessage(g, { delete: k }); } catch {}
    await sleep(SPACING_MS);
  }
});

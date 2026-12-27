// plugins/<folder>/dp.js
// ─────────────────────────────────────────────────────────────────────────────
//  DP — random profile picture (DP) pathay, sundor caption + button shoho
//
//  Picture rakar jayga — bot er root e `dp` folder, tar bhitor 3 ta folder:
//     dp/boydp/          ← sudhu boy er picture      → .boydp
//     dp/girldp/         ← sudhu girl er picture     → .girldp
//     dp/boy-girl dp/    ← mixed (boy + girl)        → .dp
//  (folder er nam ektu alada hole-o cholbe: nam e "boy" thakle boy, "girl" thakle girl,
//   duto-i thakle mixed.)
//  Ei jaygagulo khuje dekhe: plugins/dp , plugins/<folder>/dp , <cwd>/plugins/dp , <cwd>/dp
//
//  .dp                → mixed folder theke random DP (mixed na thakle sob theke)
//  .boydp             → boydp folder theke random
//  .girldp            → girldp folder theke random
//  .dp 5 / .boydp 5   → oi folder er 5 number picture
//  .dp debug          → kothay khujse, kon folder e koyta picture
//  .adddp [boy|girl|mix] [nam]  → picture e reply dile oi folder e save (owner)
//  .deldp [boy|girl|mix] <number> → mochhe (owner)
//
//  Button: "📢 View Channel" + "🖼 Next DP" (click korle oi ek-i dhoroner abar random DP)
// ─────────────────────────────────────────────────────────────────────────────
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Module } from "../../lib/plugins.js";
import gifted from "gifted-btns";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ── SETTINGS ─────────────────────────────────────────────────────────────────
const BOT_NAME = "χ-♡—͞𝐅𝐚𝐡𝐢𝐦 𝐁ᴏᴛ 🌻";
const FOOTER = "Powered by Fahim Bbz 🤧❤️‍🩹";
const CHANNEL_URL = process.env.DP_CHANNEL_URL || process.env.WA_CHANNEL_LINK || "https://whatsapp.com/channel/0029VbDLv0h1dAw6SRSiPr30";
const CHANNEL_BTN = "📢 View Channel";
const NEXT_BTN = "🖼 Next DP";
const ROOT_CANDIDATES = [
  path.join(__dirname, "..", "dp"), // plugins/dp
  path.join(__dirname, "dp"), // plugins/<folder>/dp
  path.join(process.cwd(), "plugins", "dp"),
  path.join(process.cwd(), "dp"), // bot root/dp
];
const MAX_MB = 10; // er beshi boro picture skip
const MAX_WIDTH = 1080; // pathanor age choto kore (bot halka thake)
const CLICK_COOLDOWN_MS = 2000;
const EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
// ─────────────────────────────────────────────────────────────────────────────

// ── main menu r moto style ───────────────────────────────────────────────────
const SC = {a:"ᴀ",b:"ʙ",c:"ᴄ",d:"ᴅ",e:"ᴇ",f:"ꜰ",g:"ɢ",h:"ʜ",i:"ɪ",j:"ᴊ",k:"ᴋ",l:"ʟ",m:"ᴍ",n:"ɴ",o:"ᴏ",p:"ᴘ",q:"ǫ",r:"ʀ",s:"s",t:"ᴛ",u:"ᴜ",v:"ᴠ",w:"ᴡ",x:"x",y:"ʏ",z:"ᴢ"};
const sc = (s = "") => String(s).split("").map((ch) => SC[ch.toLowerCase()] || ch).join("");

const VIBES = [
  "𝗦𝗼𝗳𝘁 𝗵𝗲𝗮𝗿𝘁, 𝘀𝘁𝗿𝗼𝗻𝗴 𝘃𝗶𝗯𝗲𝘀 🤍",
  "𝗠𝗮𝗸𝗲 𝘁𝗵𝗲𝗺 𝘄𝗼𝗻𝗱𝗲𝗿 𝘄𝗵𝗼 𝘆𝗼𝘂 𝗮𝗿𝗲 ✨",
  "𝗦𝗶𝗺𝗽𝗹𝗲. 𝗦𝘁𝘆𝗹𝗶𝘀𝗵. 𝗬𝗼𝘂𝗿𝘀. 🖤",
  "𝗚𝗼𝗼𝗱 𝘃𝗶𝗯𝗲𝘀 𝗼𝗻𝗹𝘆 🌙",
  "𝗙𝗼𝘂𝗻𝗱 𝘆𝗼𝘂𝗿 𝗻𝗲𝘅𝘁 𝗗𝗣 🌸",
  "𝗖𝗹𝗮𝘀𝘀𝘆 𝗮𝘀 𝗮𝗹𝘄𝗮𝘆𝘀 🦋",
  "𝗗𝗼𝗻'𝘁 𝗷𝘂𝘀𝘁 𝘀𝗰𝗿𝗼𝗹𝗹, 𝘀𝗮𝘃𝗲 𝗶𝘁 💫",
  "𝗠𝗼𝗼𝗱 𝘀𝗲𝘁 ✅ 𝗻𝗼𝘄 𝘀𝗲𝘁 𝘁𝗵𝗶𝘀 𝗮𝘀 𝘆𝗼𝘂𝗿 𝗗𝗣 🤍",
  "𝗕𝗲 𝘁𝗵𝗲 𝗺𝗮𝗶𝗻 𝗰𝗵𝗮𝗿𝗮𝗰𝘁𝗲𝗿 🎬",
  "𝗤𝘂𝗶𝗲𝘁 𝗹𝗼𝗼𝗸𝘀, 𝗹𝗼𝘂𝗱 𝗽𝗿𝗲𝘀𝗲𝗻𝗰𝗲 🖤",
  "𝗕𝗼𝗿𝗻 𝘁𝗼 𝘀𝘁𝗮𝗻𝗱 𝗼𝘂𝘁, 𝗻𝗼𝘁 𝘁𝗼 𝗳𝗶𝘁 𝗶𝗻 🌹",
  "𝗔 𝗹𝗶𝘁𝘁𝗹𝗲 𝗯𝗶𝘁 𝗼𝗳 𝗺𝗮𝗴𝗶𝗰 𝗶𝗻 𝗲𝘃𝗲𝗿𝘆 𝗳𝗿𝗮𝗺𝗲 ✨",
  "𝗬𝗼𝘂𝗿 𝘃𝗶𝗯𝗲 𝗮𝘁𝘁𝗿𝗮𝗰𝘁𝘀 𝘆𝗼𝘂𝗿 𝘁𝗿𝗶𝗯𝗲 💫",
  "𝗟𝗲𝘀𝘀 𝘁𝗮𝗹𝗸, 𝗺𝗼𝗿𝗲 𝗮𝘂𝗿𝗮 🔥",
  "𝗦𝘁𝗮𝘆 𝗴𝗼𝗹𝗱𝗲𝗻, 𝘀𝘁𝗮𝘆 𝗴𝗹𝗼𝘄𝗶𝗻𝗴 🌅",
  "𝗗𝗿𝗲𝗮𝗺 𝗯𝗶𝗴, 𝗹𝗼𝗼𝗸 𝗯𝗶𝗴𝗴𝗲𝗿 🌠",
  "𝗘𝗹𝗲𝗴𝗮𝗻𝗰𝗲 𝗶𝘀 𝘁𝗵𝗲 𝗼𝗻𝗹𝘆 𝗯𝗲𝗮𝘂𝘁𝘆 𝘁𝗵𝗮𝘁 𝗻𝗲𝘃𝗲𝗿 𝗳𝗮𝗱𝗲𝘀 🤍",
  "𝗢𝘄𝗻 𝘆𝗼𝘂𝗿 𝘀𝘁𝗼𝗿𝘆, 𝘄𝗲𝗮𝗿 𝘆𝗼𝘂𝗿 𝘀𝗺𝗶𝗹𝗲 😌",
  "𝗗𝗮𝗿𝗸 𝗲𝘆𝗲𝘀, 𝗯𝗿𝗶𝗴𝗵𝘁 𝘀𝗼𝘂𝗹 🌑",
  "𝗘𝘆𝗲𝘀 𝘁𝗵𝗮𝘁 𝘁𝗲𝗹𝗹 𝗮 𝘁𝗵𝗼𝘂𝘀𝗮𝗻𝗱 𝘄𝗼𝗿𝗱𝘀 👁️",
  "𝗖𝗮𝗹𝗺 𝗺𝗶𝗻𝗱, 𝘄𝗶𝗹𝗱 𝗵𝗲𝗮𝗿𝘁 🌊",
  "𝗦𝘁𝘆𝗹𝗲 𝗶𝘀 𝗮 𝘄𝗮𝘆 𝘁𝗼 𝘀𝗮𝘆 𝘄𝗵𝗼 𝘆𝗼𝘂 𝗮𝗿𝗲 🖤",
  "𝗕𝗲 𝘀𝗼 𝗴𝗼𝗼𝗱 𝘁𝗵𝗲𝘆 𝗰𝗮𝗻'𝘁 𝗶𝗴𝗻𝗼𝗿𝗲 𝘆𝗼𝘂 💎",
  "𝗠𝗼𝗼𝗻𝗹𝗶𝗴𝗵𝘁 𝗺𝗼𝗼𝗱, 𝘀𝘂𝗻𝘀𝗵𝗶𝗻𝗲 𝘀𝗼𝘂𝗹 🌙☀️",
  "𝗟𝗶𝘁𝘁𝗹𝗲 𝘁𝗵𝗶𝗻𝗴𝘀, 𝗯𝗶𝗴 𝗳𝗲𝗲𝗹𝗶𝗻𝗴𝘀 🍃",
  "𝗧𝗼𝗱𝗮𝘆'𝘀 𝗗𝗣 𝗶𝘀 𝘀𝗼𝗿𝘁𝗲𝗱, 𝘆𝗼𝘂'𝗿𝗲 𝘄𝗲𝗹𝗰𝗼𝗺𝗲 😉",
  "𝗞𝗲𝗲𝗽 𝗶𝘁 𝗰𝗹𝗮𝘀𝘀𝘆, 𝗸𝗲𝗲𝗽 𝗶𝘁 𝘆𝗼𝘂 🥀",
  "𝗦𝗽𝗮𝗿𝗸𝗹𝗲 𝗹𝗶𝗸𝗲 𝘆𝗼𝘂 𝗺𝗲𝗮𝗻 𝗶𝘁 ✨",
  "𝗣𝘂𝗿𝗲 𝘃𝗶𝗯𝗲𝘀, 𝗻𝗼 𝗳𝗶𝗹𝘁𝗲𝗿 🌿",
  "𝗦𝗮𝘃𝗲 𝗶𝘁. 𝗦𝗲𝘁 𝗶𝘁. 𝗦𝗹𝗮𝘆 𝗶𝘁. 🔥",
];
const vibe = () => VIBES[Math.floor(Math.random() * VIBES.length)];

// ── FOLDER SCAN (8 sec cache; notun picture dile nijei dhore) ─────────────────
const CATS = { boy: "Boy DP", girl: "Girl DP", mix: "Boy & Girl DP" };
let ROOT = ROOT_CANDIDATES[0];
let REPORT = [];
let _cache = null, _at = 0;

function catOfFolder(name) {
  const n = String(name).toLowerCase();
  const boy = /boy|ছেলে/.test(n), girl = /girl|মেয়ে/.test(n);
  if (boy && girl) return "mix";
  if (boy) return "boy";
  if (girl) return "girl";
  if (/mix|both|all|common/.test(n)) return "mix";
  return null;
}
function listPics(dir, report, label, depth = 0) {
  const out = [];
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  ents.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  for (const e of ents) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth < 2) out.push(...listPics(full, report, label, depth + 1)); continue; }
    const ext = path.extname(e.name).toLowerCase();
    if (!EXTS.has(ext)) { report.push(`    ⚠️ ${label}/${e.name} — picture format na`); continue; }
    let size = 0;
    try { size = fs.statSync(full).size; } catch { continue; }
    if (size > MAX_MB * 1048576) { report.push(`    ⚠️ ${label}/${e.name} — ${(size / 1048576).toFixed(1)}MB, ${MAX_MB}MB er beshi`); continue; }
    out.push({ file: e.name, full, size });
  }
  return out;
}
/** → { boy:[], girl:[], mix:[], all:[], dirs:{boy,girl,mix} } */
function scan(force = false) {
  if (!force && _cache && Date.now() - _at < 8000) return _cache;
  const report = [];
  let best = null;
  for (const root of ROOT_CANDIDATES) {
    const ex = fs.existsSync(root);
    report.push(`${ex ? "📁" : "✖️"} ${root}`);
    if (!ex) continue;
    const res = { boy: [], girl: [], mix: [], all: [], dirs: {}, root };
    let ents = [];
    try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch {}
    for (const e of ents.sort((a, b) => a.name.localeCompare(b.name))) {
      if (!e.isDirectory()) continue;
      const cat = catOfFolder(e.name);
      const pics = listPics(path.join(root, e.name), report, e.name);
      report.push(`  📂 ${e.name} → ${cat ? CATS[cat] : "category chena jay ni (nam e boy/girl likho)"} : ${pics.length} ta`);
      if (cat) { res[cat].push(...pics); res.dirs[cat] = res.dirs[cat] || path.join(root, e.name); }
      res.all.push(...pics);
    }
    const loose = listPics(root, report, ".", 99).filter((p) => path.dirname(p.full) === root);
    if (loose.length) { report.push(`  🖼 root e alga picture: ${loose.length} ta`); res.all.push(...loose); }
    if (res.all.length && !best) best = res;
  }
  if (best) ROOT = best.root;
  else ROOT = ROOT_CANDIDATES.find((p) => fs.existsSync(p)) || ROOT_CANDIDATES[0];
  REPORT = report;
  _cache = best || { boy: [], girl: [], mix: [], all: [], dirs: {}, root: ROOT };
  _at = Date.now();
  return _cache;
}
/** kon category te kon list: mix khali hole sob theke */
function listFor(cat) {
  const sc2 = scan();
  if (cat === "boy") return sc2.boy;
  if (cat === "girl") return sc2.girl;
  return sc2.mix.length ? sc2.mix : sc2.all;
}

// ── RANDOM (ek-i picture porpor ashbe na; shob dekhano sesh hole abar shuru) ──
const bags = new Map();
function nextIndex(chat, total) {
  let bag = (bags.get(chat) || []).filter((i) => i < total);
  if (!bag.length) {
    bag = Array.from({ length: total }, (_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  const idx = bag.pop();
  bags.set(chat, bag);
  return idx;
}

// ── PICTURE → JPEG buffer (boro hole choto kore) ─────────────────────────────
async function loadPic(file) {
  let buf = fs.readFileSync(file);
  try {
    const { Jimp, JimpMime } = await import("jimp");
    const img = await Jimp.read(buf);
    if (img.width > MAX_WIDTH) img.resize({ w: MAX_WIDTH });
    buf = await img.getBuffer(JimpMime.jpeg, { quality: 88 });
  } catch {}
  return buf;
}

// ── SEND ─────────────────────────────────────────────────────────────────────
const buttons = (cat) => [
  { name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: CHANNEL_BTN, url: CHANNEL_URL }) },
  { id: `dp:next:${cat}`, text: NEXT_BTN },
];

function captionFor(total, cat) {
  return (
    `*╭─── ✧ ${BOT_NAME} ✧ ───╮*\n` +
    `*│ 🖼 ${sc(CATS[cat] || "dp collection")}*\n` +
    `*│ 🗂 ${sc("total dp")} :* ${total}\n` +
    `*╰─────────── 𓋜 ───────────╯*\n\n` +
    `${vibe()}\n\n` +
    `_${sc("tap next dp for another one")} 👇_`
  );
}

async function sendDp(sock, jid, list, idx, cat) {
  const item = list[idx];
  const image = await loadPic(item.full);
  const text = captionFor(list.length, cat);
  const base = { title: BOT_NAME, text, footer: FOOTER, buttons: buttons(cat), image: { buffer: image } };
  try {
    return await gifted.sendButtons(sock, jid, base);
  } catch (e) {
    console.error("[dp] buttons failed, plain image:", e?.message);
    return await sock.sendMessage(jid, { image, caption: text + `\n\n📢 ${CHANNEL_URL}` });
  }
}

async function sendRandom(message, cat = "mix") {
  const list = listFor(cat);
  if (!list.length) {
    scan(true);
    return message.send(
      `⚠️ ${CATS[cat]} folder e kono picture pai nai.\n\nEkhane khujsi:\n` + REPORT.join("\n") +
        "\n\n`dp` folder e `boydp`, `girldp` ar `boy-girl dp` folder banao, tar bhitor picture rakho. Ba picture e reply diye `.adddp boy` dao.",
    );
  }
  const idx = nextIndex(message.from + "|" + cat, list.length);
  return sendDp(message.conn || message.client, message.from, list, idx, cat);
}

async function handle(message, match, cat) {
  try {
    const arg = String(match || "").trim().toLowerCase();
    if (arg === "debug") {
      const r = scan(true);
      return message.send(
        `🔎 *dp debug*\n\n${REPORT.join("\n")}\n\n✅ Using: ${ROOT}\n` +
          `👦 Boy: ${r.boy.length}  |  👧 Girl: ${r.girl.length}  |  👫 Mixed: ${r.mix.length}  |  🖼 Total: ${r.all.length}`,
      );
    }
    if (/^\d+$/.test(arg)) {
      const list = listFor(cat);
      const n = parseInt(arg, 10);
      if (!list.length) return sendRandom(message, cat);
      if (n < 1 || n > list.length) return message.send(`⚠️ ${CATS[cat]}: 1 theke ${list.length} er moddhe number dao.`);
      return sendDp(message.conn || message.client, message.from, list, n - 1, cat);
    }
    if (cat === "mix" && /^(boy|girl)$/.test(arg)) return await sendRandom(message, arg);
    try { await message.react("🖼"); } catch {}
    return await sendRandom(message, cat);
  } catch (e) {
    console.error("[dp]", e);
    return message.send("❌ DP pathano gelo na: " + (e?.message || e));
  }
}

Module({
  command: "dp",
  aliases: ["randomdp", "getdp", "bgdp"],
  package: "media",
  description: "Random DP (boy+girl mixed): .dp | .dp <number> | .dp debug",
})((m, match) => handle(m, match, "mix"));
Module({
  command: "boydp",
  aliases: ["boydps", "bdp"],
  package: "media",
  description: "Random boy DP: .boydp | .boydp <number>",
})((m, match) => handle(m, match, "boy"));
Module({
  command: "girldp",
  aliases: ["girldps", "gdp"],
  package: "media",
  description: "Random girl DP: .girldp | .girldp <number>",
})((m, match) => handle(m, match, "girl"));

// ═════════════ BUTTON CLICK ═════════════
function clickId(m) {
  const raw = m?.message ? m : m?.data || m?.raw || m;
  let c = raw?.message;
  for (let i = 0; i < 3 && c; i++) c = c.ephemeralMessage?.message || c.viewOnceMessage?.message || c;
  if (!c) return String(m?.body || "");
  const nf = c.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
  if (nf) { try { const id = JSON.parse(nf)?.id; if (id) return String(id); } catch {} }
  return String(
    c.buttonsResponseMessage?.selectedButtonId ||
      c.templateButtonReplyMessage?.selectedId ||
      c.listResponseMessage?.singleSelectReply?.selectedRowId ||
      m?.body || "",
  );
}
const lastClick = new Map();
Module({ on: "message", light: true })(async (message) => {
  try {
    const id = clickId(message);
    if (!id.startsWith("dp:next")) return;
    const cat = ["boy", "girl", "mix"].includes(id.split(":")[2]) ? id.split(":")[2] : "mix";
    const now = Date.now();
    if (now - (lastClick.get(message.from) || 0) < CLICK_COOLDOWN_MS) return;
    lastClick.set(message.from, now);
    await sendRandom(message, cat);
  } catch (e) {
    console.error("[dp:click]", e);
  }
});

// ═════════════ .adddp / .deldp (owner) ═════════════
function unwrap(c) {
  for (let i = 0; i < 4 && c; i++) {
    const inner = c.ephemeralMessage?.message || c.viewOnceMessage?.message || c.viewOnceMessageV2?.message || c.documentWithCaptionMessage?.message;
    if (!inner) break;
    c = inner;
  }
  return c;
}
function quotedOf(m) {
  const raw = m?.message && m?.key ? m : m?.data || m?.raw || m;
  const c = unwrap(raw?.message);
  if (!c) return null;
  let ci = null;
  for (const k of Object.keys(c)) if (c[k]?.contextInfo) { ci = c[k].contextInfo; break; }
  if (!ci?.quotedMessage) return null;
  return { key: { remoteJid: m.from, id: ci.stanzaId, participant: ci.participant, fromMe: false }, message: unwrap(ci.quotedMessage) };
}

Module({
  command: "adddp",
  package: "media",
  description: "Picture e reply diye .adddp [boy|girl|mix] [nam] — dp folder e save hobe",
})(async (message, match) => {
  try {
    if (!message.isfromMe && !message.isFromMe) return message.send("⚠️ Shudhu bot owner picture add korte parbe.");
    const q = quotedOf(message);
    const im = q?.message?.imageMessage;
    const dm = q?.message?.documentMessage;
    if (!im && !(dm && /image/i.test(dm.mimetype || ""))) return message.send("⚠️ Ekta *picture e reply* diye `.adddp` dao.");
    const { downloadMediaMessage } = await import("@whiskeysockets/baileys");
    const buf = await downloadMediaMessage({ key: q.key, message: q.message }, "buffer", {}, { reuploadRequest: (message.conn || message.client)?.updateMediaMessage });
    if (!buf?.length) return message.send("❌ Picture download hoy nai, abar chesta koro.");
    if (buf.length > MAX_MB * 1048576) return message.send(`❌ Picture ${MAX_MB}MB er beshi.`);

    const parts = String(match || "").trim().split(/\s+/).filter(Boolean);
    const cat = ["boy", "girl", "mix"].includes((parts[0] || "").toLowerCase()) ? parts.shift().toLowerCase() : "mix";
    const sc0 = scan(true);
    const dir = sc0.dirs[cat] || path.join(ROOT, cat === "boy" ? "boydp" : cat === "girl" ? "girldp" : "boy-girl dp");
    fs.mkdirSync(dir, { recursive: true });
    const clean = parts.join(" ").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim().slice(0, 40);
    const n = (sc0[cat]?.length || 0) + 1;
    let base = clean || `dp_${n}`;
    const ext = /png/i.test(im?.mimetype || dm?.mimetype || "") ? ".png" : /webp/i.test(im?.mimetype || dm?.mimetype || "") ? ".webp" : ".jpg";
    let file = base + ext;
    for (let i = 2; fs.existsSync(path.join(dir, file)); i++) file = `${base} (${i})${ext}`;
    fs.writeFileSync(path.join(dir, file), buf);
    try { await message.react("✅"); } catch {}
    return message.send(`✅ DP saved (${CATS[cat]}): *${file}*\n🖼 ${CATS[cat]}: ${listFor(cat === "mix" ? "mix" : cat).length || scan(true)[cat].length}`);
  } catch (e) {
    console.error("[adddp]", e);
    return message.send("❌ Save hoy nai: " + (e?.message || e));
  }
});

Module({
  command: "deldp",
  package: "media",
  description: ".deldp [boy|girl|mix] <number> — oi number er DP mochhe",
})(async (message, match) => {
  try {
    if (!message.isfromMe && !message.isFromMe) return message.send("⚠️ Shudhu bot owner delete korte parbe.");
    const parts = String(match || "").trim().split(/\s+/).filter(Boolean);
    const cat = ["boy", "girl", "mix"].includes((parts[0] || "").toLowerCase()) ? parts.shift().toLowerCase() : "mix";
    scan(true);
    const list = listFor(cat);
    const n = parseInt(parts[0], 10);
    if (!n || n < 1 || n > list.length) return message.send(`⚠️ Usage: .deldp [boy|girl|mix] <1-${list.length || 0}>`);
    const item = list[n - 1];
    fs.unlinkSync(item.full);
    scan(true);
    return message.send(`🗑 Deleted: *${item.file}*\n🖼 ${CATS[cat]} baki: ${listFor(cat).length}`);
  } catch (e) {
    return message.send("❌ Delete hoy nai: " + (e?.message || e));
  }
});

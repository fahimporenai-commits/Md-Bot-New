// plugins/<folder>/nightgc.js
// ─────────────────────────────────────────────────────────────────────────────
//  NIGHT GC — raat e group auto off (Good Night msg), shokale auto on (Good Morning msg)
//
//  .nightgc on | off | status   → ei group e system chalu / bondho / obostha
//  .setgcoff 12:00              → koyta e group off hobe (raat)
//  .setgcon 10:20               → koyta e group on hobe (shokal)
//  .nightgc test                → duto message er preview dekhay (group lock hoy na)
//
//  Shomoy lekhar niyom: 12:00 = raat 12 ta, 10:20 = shokal 10:20. am/pm dileo hoy (11:30pm, 7am).
//  Shomoy set na korle niche er DEFAULT_OFF / DEFAULT_ON cholbe.
// ─────────────────────────────────────────────────────────────────────────────
import fs from "fs";
import path from "path";
import gifted from "gifted-btns";
import { Jimp, JimpMime } from "jimp";
import { Module } from "../../lib/plugins.js";
import { db } from "../../lib/client.js";
import { getTheme } from "../../Themes/themes.js";

const theme = getTheme();

// ── SETTINGS ─────────────────────────────────────────────────────────────────
const TZ = "Asia/Dhaka";
const TICK_MS = 15000;
const FOOTER = "Powered by Fahim Bot";
const BOT_TITLE = "Fahim Bot";

// Manual default shomoy (24 ghonta, "HH:MM"). Group e set na thakle eta cholbe.
const DEFAULT_OFF = "00:00"; // raat 12:00 e group off
const DEFAULT_ON = "10:00"; // shokal 10:00 e group on

// 📢 Button er link (apnar WhatsApp Channel). Khali "" dile button thakbe na.
const CHANNEL_URL =
  process.env.WA_CHANNEL_LINK || "https://whatsapp.com/channel/0029VbDLv0h1dAw6SRSiPr30";
const NIGHT_BTN_TEXT = "🌙 Good Night";
const MORNING_BTN_TEXT = "🌅 Good Morning";

// 🖼 Message er sathe pic (khali "" dile pic jabe na). Duto alada.
const NIGHT_PIC_URL = "";
const MORNING_PIC_URL = "";

// Ek ghonta er beshi deri hole (bot offline chhilo) message pathabe na, shudhu chupchap group off/on korbe
const LATE_LIMIT_MIN = 90;
// ─────────────────────────────────────────────────────────────────────────────

// ── RANDOM MESSAGES (apnar nijer message) ───────────────────────────────────
// Nijer notun message jora dite: ["..."] er bhitore notun line "..." (ba `...`) hishebe add korun.
// Shob khane ekta ekta kore random pathabe, porpor ek-i message ashbe na.
const NIGHT_MSGS = [
  "🕋 — 𝐀ꜱꜱᴀʟᴀᴍᴜ 𝐀ʟᴀɪᴋᴜᴍ 𝐄ᴠᴇʀʏᴏ𝐧ᴇ 🤍✨\n \n🌚 𝐆ʀᴏᴜ 𝐏𝐎ꜰꜰ 𝐅ᴏʀ 𝐍ɪɢʜᴛ 🚫\n \n🕰️ — 𝐎ᴩᴇɴ 𝐓ɪᴍᴇ: 𝐌ᴏʀɴɪɢ-🤍\n\n💫 𝐀ʟʟᴀʜ 𝐇ᴀꜰᴇᴢ 𝐄ᴠᴇ𝐫ʏᴏ𝐧ᴇ 🤲🏻🫧\n \n— 𝘎ᴏᴏᴅ ɴɪɢʜᴛ ᴇᴠʀʏᴏɴᴇ \n \n* ᴩᴏᴡᴇʀᴅ ʙʏ ꜰᴀʜɪᴍ ʙᴏᴛ",
  "🌙😴GROUP OFF😴🌙\n\n*ওইইই! রাইত কয়টা বাজে দেখছো নি*? 👀\n*এখনো আড্ডা! মা-য়ে দেখলে কান মলা দিবো!* 😂\n*গ্রুপ OFF করি দিলাম, তালা মারি দিলাম!* 🔒\n*এখন সবাই মোবাইল থুইয়া ঘুমাও!*\n\n*যে ঘুমাইতো না, কালকে তারে গ্রুপ থাকি*\n*উঠাইয়া পুকুরো ফালাই দিমু!*🤣\n\n`Good Night` *পাগল-পাগলির দল*!",
  "😴💖 GROUP OFF 💖😴\n\n_আমি ঘুমাইতাম যাইরাম গো!_\n_তোমরা জাগিয়া থাকলে আমার ঘুম আইতো না!_ 🥺\n\n_হের লাগি গ্রুপটা তালা মারি লইয়া যাইরাম_! 🔒😂\n_চাবি আমার বালিশের তলে!_\n\n_সকালে উঠিয়া চাবি খুলমু, তখন আইয়ো!_\n_Good Night সবাইরে!_ 🌙✨",
  "🔒 GROUP OFF 🔒\n\n*ঘোষণা! ঘোষণা*! 📢\n*রাইত হই গেছে, ভূত আইবো!* 👻\n*যে এখনো অনলাইনে থাকবো, ভূতে তারে ধরবো!*\n\n*বাঁচতে চাইলে এখনই ঘুমাও!*😂🌙\n*কালকে সকালে আবার পাগলামি হইবো!*",
  "🌙 GROUP OFF 🌙\n\n\n~বন্ধুরা, আমার চোখে ঘুম, তোমরার চোখে মোবাইল!~ 😴📱\n_*এখন গ্রুপ বন্ধ, আড্ডা বন্ধ*!_\n\n_*যাও, বালিশ জড়াইয়া ধরো,*_\n_*আমারে জড়াইয়া ধরার স্বপ্ন দেখিও না!*_ 🤣💜\n\n* Good Night!",
  "🌚 *𝐍𝐢𝐠𝐡𝐭 𝐌𝐨𝐝𝐞 𝐎𝐍*\n\n✨ 𝐀𝐬𝐬𝐚𝐥𝐚𝐦𝐮 𝐀𝐥𝐚𝐢𝐤𝐮𝐦 🤍\n🔒 𝐆𝐫𝐨𝐮𝐩 𝐂𝐥𝐨𝐬𝐞𝐝 𝐅𝐨𝐫 𝐍𝐨𝐰\n\n🕰️ 𝐀𝐠𝐚𝐢𝐧 𝐎𝐩𝐞𝐧 Morning \n💤 𝐒𝐥𝐞𝐞𝐩 𝐖𝐞𝐥𝐥 𝐄𝐯𝐞𝐫𝐲𝐨𝐧𝐞\n\n🤲🏻 𝐀𝐥𝐥𝐚𝐡 𝐇𝐚𝐟𝐞𝐳 🫧",
  "(˶ᵔᵕᵔ˶) *𝐆𝐫𝐨𝐮𝐩 𝐎𝐟𝐟*\n\n🕋 𝐀𝐬𝐬𝐚𝐥𝐚𝐦𝐮 𝐀𝐥𝐚𝐢𝐤𝐮𝐦 🤍\n🌙 𝐆𝐨𝐨𝐝 𝐍𝐢𝐠𝐡𝐭 𝐄𝐯𝐞𝐫𝐲𝐨𝐧𝐞 ✨\n\n🚫 𝐍𝐨 𝐂𝐡𝐚𝐭 𝐍𝐨𝐰\n⏰ 𝐎𝐩𝐞𝐧: 𝐌𝐨𝐫𝐧𝐢𝐧𝐠 \n\n💫 𝐀𝐥𝐥𝐚𝐡 𝐇𝐚𝐟𝐞𝐳 🤲🏻\n*—🫧*",
  "╭─❖ 🔒 *গ্রুপ বন্ধ* ❖─╮\n│\n│ 🕋 *আসসালামু আলাইকুম*\n│ 🌙 *শুভ রাত্রি সবাইকে*\n│\n│ 🚫 *রাতে চ্যাট বন্ধ*\n│ ⏰ *খুলবে সকাল*\n│\n│ 🤲🏻 *আল্লাহ হাফেজ*\n╰─❖ *ফাহিম বট* ❖─╯",
  "*╭─────────────────╮*\n│ ✮͢⃟𝐆𝐨𝐨𝐝 𝐍ɪɢʜᴛ ✮\n│╭─────── ♡ ───────\n││♡ ➤ *কুত্তার চোখে জ্বল* 🐕💦\n││\n││♡ ➤ *𝙶𝚘𝚘𝚍 𝚗𝚒𝚐𝚑𝚝 𝚊𝚕𝚕* 😴\n││\n││♡ ➤ *বউ থাকলে চুমাও* 😘\n││\n││♡ ➤ *𝙽𝚊 𝚝𝚑𝚊𝚔𝚕𝚎 𝚐𝚑𝚞𝚖𝚊𝚠* 😴\n││\n││♡ ➤ *জামাই থাকলে চুমাও* 💋\n││\n││♡ ➤ *𝙽𝚊 𝚝𝚑𝚊𝚔𝚕𝚎 𝚐𝚑𝚞𝚖𝚊𝚠* 😂\n││\n││♡ ➤ *গাইস বউ নাই কপালে* 🤦‍♂️\n││\n││♡ ➤ *𝚔𝚘𝚝𝚑𝚊 𝚑𝚘𝚋𝚎 𝚜𝚘𝚔𝚊𝚕𝚎* 🥰\n│╰────────────────",
];

const MORNING_MSGS = [
  "🕋 — 𝐀ꜱꜱᴀʟᴀᴍᴜ 𝐀ʟᴀɪᴋᴜᴍ 𝐄ᴠᴇʀʏᴏ𝐧ᴇ 🤍✨\n \n🌚 𝐆ʀᴏᴜ𝐏 𝐎𝘱𝘦𝘯 𝐅ᴏʀ ᗰσʀɴɪɴɢ 🚫\n \n\n✿ ᒪꫀтѕ Iɴᴊᴏʏ  𝐄ᴠᴇ𝐫ʏᴏ𝐧ᴇ 🤲🏻🫧\n \n— 𝘎ᴏᴏᴅ ᗰσяиιиg ᴇᴠʀʏᴏɴᴇ \n \n* ᴩᴏᴡᴇʀᴅ ʙʏ ꜰᴀʜɪᴍ ʙᴏᴛ",
  "☀️😂 GOOD MORNING 😂☀️\n\n* *উঠো উঠো পাগল-পাগলির দল!* 👀\n* *সূর্য উঠি গেছে, তোমরা এখনো বালিশের লগে প্রেম কররায় নি?* 🤣\n\n* *চোখ মেলো, মুখ ধোও, চা খাও! ☕*\n* *তারপর গ্রুপো আইয়া হাজিরা দাও!*\n\n* *যে সবার আগে Good Morning কইবো,*\n* *তারে আজকে আমি একটা ভার্চুয়াল চকলেট দিমু!* 🍫😜\n\n* সবার দিনটা সুন্দর যাউক! 🌸💜",
  "˗ˏˋ 🌤️ ˎˊ˗ *শুভ সকাল*\n\n🕋 *আসসালামু আলাইকুম* ✨\n(˶ᵔᵕᵔ˶) *কেমন আছো সবাই?*\n\n🔓 *গ্রুপ খোলা*\n💬 *চ্যাট শুরু করো*\n\n🤲🏻 *দিনটা হোক হাসিখুশি*\n˗ˏˋ *ফাহিম বট* ˎˊ˗",
  "╭─❖ 🌤️ *শুভ সকাল* ❖─╮\n│\n│ 🕋 *আসসালামু আলাইকুম*\n│ 🤍 *সবাই কেমন আছো?*\n│\n│ 🔓 *গ্রুপ খোলা হলো*\n│ 💬 *এখন চ্যাট শুরু করো*\n│\n│ 🤲🏻 *দিনটা সুন্দর হোক*\n╰─❖ *ফাহিম বট* ❖─╯",
  "*╭─────────────────╮*\n│ ✮͢⃟𝐒𝐡𝐮𝐯𝐨 𝐒𝐨𝐤𝐚𝐥 ✮\n│╭─────── ♡ ───────\n││♡ ➤ *আসসালামু আলাইকুম* 🕋🤍\n││\n││♡ ➤ *𝚂𝚑𝚞𝚟𝚘 𝚜𝚘𝚔𝚊𝚕 𝚜𝚘𝚋𝚊𝚒𝚔𝚎* 🌤️\n││\n││♡ ➤ *ঘুম কেমন হইলো* 😴\n││\n││♡ ➤ *𝙽𝚊𝚜𝚝𝚊 𝚔𝚘𝚛𝚜𝚘* 🍳\n││\n││♡ ➤ *গ্রুপ এখন ওপেন* 🔓\n││\n││♡ ➤ *𝚜𝚘𝚋𝚊𝚒 𝚌𝚑𝚊𝚝𝚎 𝚊𝚜𝚑𝚘* 💬\n││\n││♡ ➤ *দিনটা সুন্দর হোক* ✨\n│╰────────────────",
  "*╭─────────────────╮*\n│ ✮͢⃟𝐆𝐨𝐨𝐝 𝐌𝐨𝐫𝐧𝐢𝐧𝐠 ✮\n│╭─────── ♡ ───────\n││♡ ➤ *ঘুম থেকে উঠো* 🥱☀️\n││\n││♡ ➤ *𝙶𝚘𝚘𝚍 𝚖𝚘𝚛𝚗𝚒𝚗𝚐 𝚊𝚕𝚕* 🌤️\n││\n││♡ ➤ *চা খাইছো নাকি* ☕\n││\n││♡ ➤ *𝙽𝚊 𝚔𝚑𝚊𝚒𝚕𝚎 𝚔𝚑𝚊𝚠* 😋\n││\n││♡ ➤ *মুখ ধুইছো নাকি* 🪥\n││\n││♡ ➤ *𝙽𝚊 𝚍𝚑𝚞𝚒𝚕𝚎 𝚍𝚑𝚊𝚠* 😂\n││\n││♡ ➤ *গাইস গ্রুপ খুললাম* 🔓\n││\n││♡ ➤ *𝚊𝚍𝚍𝚊 𝚑𝚘𝚋𝚎 𝚎𝚔𝚑𝚘𝚗𝚎* 🥰\n│╰────────────────",
];
// ─────────────────────────────────────────────────────────────────────────────

// ── STORAGE ──────────────────────────────────────────────────────────────────
// Railway te Volume lagale oi path NIGHTGC_DATA_DIR e din (jemon /data)
const DATA_DIR = process.env.NIGHTGC_DATA_DIR || path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "nightgc.json");
let store = { groups: {} };
try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const j = JSON.parse(fs.readFileSync(FILE, "utf8"));
  if (j && typeof j.groups === "object") store = j;
} catch {}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(FILE, JSON.stringify(store, null, 2)); } catch (e) { console.error("[nightgc] save:", e?.message); }
  }, 300);
}
const grp = (jid) => (store.groups[jid] ||= { enabled: false, off: null, on: null, locked: false });
const offOf = (g) => g?.off || DEFAULT_OFF;
const onOf = (g) => g?.on || DEFAULT_ON;

let SOCK = null;
const sockOf = (m) => m?.conn || m?.client || m?.sock || null;
const dbNs = (m) => m?.botnum || SOCK?.user?.id || "fahim_bbz_bot";
function mirrorDb(m, jid, enabled) {
  try { db.setHot(dbNs(m), `nightgc:enabled:${jid}`, Boolean(enabled)); } catch {}
}

// ── TIME HELPERS ─────────────────────────────────────────────────────────────
function dhakaNow() {
  if (globalThis.__NIGHTGC_NOW) return globalThis.__NIGHTGC_NOW; // (test hook)
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hour: "numeric", minute: "numeric", hour12: false,
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return { min: (parseInt(get("hour"), 10) % 24) * 60 + parseInt(get("minute"), 10) };
}
const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const toHHMM = (min) => {
  const x = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
};
function fmt12(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
/** raat er shomoy: group off hobe ei shomoy theke on shomoy porjonto (raat paar hoye jete pare) */
function inNight(g, nowMin) {
  const off = toMin(offOf(g)), on = toMin(onOf(g));
  if (off === on) return false;
  return off < on ? nowMin >= off && nowMin < on : nowMin >= off || nowMin < on;
}
const sinceMin = (nowMin, boundaryHHMM) => (nowMin - toMin(boundaryHHMM) + 1440) % 1440;
const untilMin = (nowMin, hhmm) => (toMin(hhmm) - nowMin + 1440) % 1440;
function dur(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Shomoy bujhe "HH:MM" dey.
 *  kind="off": 12 → raat 12:00 (00:00), 6-11 → PM, 1-5 → AM
 *  kind="on" : 12 → dupur 12:00, 1-11 → AM
 *  am/pm likhle sheta-i dhore. 13+ hole 24 ghonta.
 */
function parseTime(raw, kind) {
  const s = String(raw || "").trim().toLowerCase().replace(/\./g, ":").replace(/\s+/g, "");
  const m = s.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)?$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const mi = m[2] ? parseInt(m[2], 10) : 0;
  if (mi > 59 || h > 23) return null;
  if (m[3] === "pm") { if (h < 12) h += 12; }
  else if (m[3] === "am") { if (h === 12) h = 0; }
  else if (h <= 12) {
    if (kind === "off") {
      if (h === 12) h = 0;
      else if (h >= 6) h += 12;
    } else if (h === 12) h = 12;
  }
  return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
}

// ── GROUP HELPERS ────────────────────────────────────────────────────────────
const normJid = (j) => String(j || "").split(":")[0].split("@")[0];
async function botIsAdmin(sock, jid) {
  try {
    const meta = await sock.groupMetadata(jid);
    const ids = [sock.user?.id, sock.user?.lid].filter(Boolean).map(normJid);
    const me = (meta.participants || []).find((p) =>
      [p.id, p.jid, p.lid, p.phoneNumber].filter(Boolean).map(normJid).some((x) => ids.includes(x)),
    );
    return me ? !!me.admin : null;
  } catch { return null; }
}
const lastErr = new Map(); // jid → { at, msg }
const withTimeout = (p, ms, label) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${label} timed out`)), ms))]);
async function setLock(sock, jid, lock) {
  try {
    await withTimeout(sock.groupSettingUpdate(jid, lock ? "announcement" : "not_announcement"), 20000, "groupSettingUpdate");
    lastErr.delete(jid);
    return true;
  } catch (e) {
    const msg = String(e?.message || e);
    lastErr.set(jid, { at: Date.now(), msg });
    console.error(`[nightgc] ${lock ? "lock" : "unlock"} failed (${jid}):`, msg);
    if (/closed|not open|connection|timed out|timeout|socket|stream/i.test(msg)) return "offline";
    return false;
  }
}

// ── MESSAGES ─────────────────────────────────────────────────────────────────
const lastPick = new Map(); // jid|kind → last index (ek-i message porpor na ashe)
function pick(list, key) {
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === lastPick.get(key)) i = (i + 1) % list.length;
  lastPick.set(key, i);
  return list[i];
}

// Apnar message-i jabe, kono box/extra lekha jora hobe na
const nightText = (g, jid) => pick(NIGHT_MSGS, jid + "n");
const morningText = (g, jid) => pick(MORNING_MSGS, jid + "m");

const picCache = new Map(); // url → Buffer|null
async function getPic(url) {
  if (!url) return null;
  if (picCache.has(url)) return picCache.get(url);
  let out = null;
  try {
    const res = await fetch(url);
    if (res.ok) {
      let buf = Buffer.from(await res.arrayBuffer());
      try {
        const img = await Jimp.read(buf);
        if (img.width > 900) img.resize({ w: 900 });
        buf = await img.getBuffer(JimpMime.jpeg, { quality: 86 });
      } catch {}
      out = buf;
    }
  } catch (e) { console.error("[nightgc] pic download:", e?.message); }
  picCache.set(url, out);
  return out;
}

async function sendAnnouncement(sock, jid, text, { btnText, picUrl }) {
  const foot = `\n\n_⚡ ${FOOTER}_`;
  const pic = await getPic(picUrl);
  const buttons = CHANNEL_URL
    ? [{ name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: btnText, url: CHANNEL_URL }) }]
    : null;

  if (buttons && gifted?.sendButtons) {
    const base = { title: BOT_TITLE, text, footer: FOOTER, buttons };
    const tries = pic
      ? [{ ...base, image: { buffer: pic } }, ...(picUrl ? [{ ...base, image: { url: picUrl } }] : []), base]
      : [base];
    for (const opts of tries) {
      try { return await gifted.sendButtons(sock, jid, opts); }
      catch (e) { console.error("[nightgc] button msg failed:", e?.message); }
    }
  }
  if (pic) {
    try { return await sock.sendMessage(jid, { image: pic, caption: text + foot }); }
    catch (e) { console.error("[nightgc] image send failed:", e?.message); }
  }
  return await sock.sendMessage(jid, { text: text + foot });
}
// .gcpic off dile ei group e pic jabe na (default: on)
const picOn = (g) => g?.pic !== false;
const announceNight = (sock, jid, g) => sendAnnouncement(sock, jid, nightText(g, jid), { btnText: NIGHT_BTN_TEXT, picUrl: picOn(g) ? NIGHT_PIC_URL : "" });
const announceMorning = (sock, jid, g) => sendAnnouncement(sock, jid, morningText(g, jid), { btnText: MORNING_BTN_TEXT, picUrl: picOn(g) ? MORNING_PIC_URL : "" });

// ── SCHEDULER (ekta-i timer, shob group dekhe; reconnect-safe) ───────────────
const retryAt = new Map();
let busy = false, busyAt = 0, lastTick = 0, lastSkip = "";

async function processGroup(sock, jid, g, now) {
  const night = inNight(g, now.min);

  if (night && !g.locked) {
    if ((retryAt.get(jid) || 0) > Date.now()) return;
    const r = await setLock(sock, jid, true);
    if (r === "offline") return;
    if (r) {
      g.locked = true; g.fail = 0; save();
      if (sinceMin(now.min, offOf(g)) <= LATE_LIMIT_MIN) {
        withTimeout(announceNight(sock, jid, g), 45000, "announce").catch((e) => console.error("[nightgc] announce:", e?.message));
      }
    } else {
      g.fail = (g.fail || 0) + 1;
      retryAt.set(jid, Date.now() + (g.fail >= 3 ? 5 * 60 * 1000 : 0));
      if (g.fail === 3 && !g.warned && (await botIsAdmin(sock, jid)) === false) {
        g.warned = true; save();
        try { await sock.sendMessage(jid, { text: "⚠️ Night GC: group lock korte parchi na. Bot ke *group admin* korun." }); } catch {}
      }
    }
  } else if (!night && g.locked) {
    if ((retryAt.get(jid) || 0) > Date.now()) return;
    const r = await setLock(sock, jid, false);
    if (r === "offline") return;
    if (r) {
      g.locked = false; g.fail = 0; save();
      if (sinceMin(now.min, onOf(g)) <= LATE_LIMIT_MIN) {
        withTimeout(announceMorning(sock, jid, g), 45000, "announce").catch((e) => console.error("[nightgc] announce:", e?.message));
      }
    } else {
      g.fail = (g.fail || 0) + 1;
      retryAt.set(jid, Date.now() + (g.fail >= 3 ? 5 * 60 * 1000 : 0));
    }
  }
}

const inflight = new Map(); // jid → start ts (ek group atkale onnogulo atke na)
async function tick() {
  const sock = SOCK;
  if (!sock) { lastSkip = "socket nei (kono message ashe ni)"; return; }
  lastSkip = ""; lastTick = Date.now();
  const now = dhakaNow();
  for (const [jid, g] of Object.entries(store.groups)) {
    if (!g.enabled) continue;
    const st = inflight.get(jid);
    if (st && Date.now() - st < 90000) continue;
    inflight.set(jid, Date.now());
    withTimeout(processGroup(sock, jid, g, now), 80000, "processGroup")
      .catch((e) => console.error("[nightgc] tick error:", e?.message || e))
      .finally(() => inflight.delete(jid));
  }
}
if (globalThis.__nightgcTimer) clearInterval(globalThis.__nightgcTimer);
globalThis.__nightgcTimer = setInterval(tick, TICK_MS);
globalThis.__nightgcTimer.unref?.();

// ── COMMAND HELPERS ──────────────────────────────────────────────────────────
async function reply(message, text) {
  try { return await message.send(text); }
  catch { try { return await sockOf(message).sendMessage(message.from, { text }); } catch {} }
}
async function canManage(message) {
  try { await message.loadGroupInfo?.(); } catch {}
  return !!(message.isAdmin || message.isfromMe || message.isFromMe || message.key?.fromMe);
}

function statusBox(g, now) {
  const night = inNight(g, now.min);
  const custom = (v) => (v ? " ✎" : "");
  const nextLine = night
    ? `🌅 Group on hobe: ${fmt12(onOf(g))}  (${dur(untilMin(now.min, onOf(g)))} por)`
    : `🌙 Group off hobe: ${fmt12(offOf(g))}  (${dur(untilMin(now.min, offOf(g)))} por)`;
  return (
    `╭─────❒ 🌙 *𝐍𝐈𝐆𝐇𝐓 𝐆𝐂* ❒\n` +
    `│ 🔘 System    : ${g.enabled ? "🟢 ON" : "🔴 OFF"}\n` +
    `│ 🌙 Off time  : ${fmt12(offOf(g))}${custom(g.off)}\n` +
    `│ 🌅 On time   : ${fmt12(onOf(g))}${custom(g.on)}\n` +
    `│ 🖼 Pic        : ${picOn(g) ? "🟢 ON" : "🔴 OFF"}\n` +
    `├───────────────────\n` +
    `│ 🔐 Group ekhon : ${g.locked ? "🔒 Off (raat)" : "🔓 Open"}\n` +
    `│ ⏰ Ekhon       : ${fmt12(toHHMM(now.min))}\n` +
    `│ ${nextLine}\n` +
    `╰───────────────────❒`
  );
}

// ═════════════ .nightgc ═════════════
Module({
  command: "nightgc",
  aliases: ["gcnight", "autonight"],
  package: "group",
  description: "Raat e group auto off, shokale auto on: .nightgc on | off | status",
})(async (message, match) => {
  SOCK = sockOf(message) || SOCK;
  const jid = message.from;
  if (!message.isGroup) return reply(message, theme?.isGroup || "🚫 Eta shudhu group e byabohar kora jabe!");
  if (!(await canManage(message))) return reply(message, theme?.isAdmin || "🚫 Shudhu group admin ra byabohar korte parben!");

  const g = grp(jid);
  const sock = sockOf(message);
  const now = dhakaNow();
  const action = String(match || "").trim().split(/\s+/)[0]?.toLowerCase();

  if (action === "on") {
    const already = g.enabled;
    g.enabled = true; save(); mirrorDb(message, jid, true);
    let warn = "";
    if ((await botIsAdmin(sock, jid)) === false) {
      warn = "\n\n⚠️ *Bot ekhon admin na!* Admin na hole group off/on hobe na. Bot ke admin korun.";
    }
    const nowNight = inNight(g, now.min);
    await reply(
      message,
      (already ? "⚠️ Night GC age thekei chalu ache!\n\n" : "🟢 *Night GC Activated* 🌙\n\n") +
        statusBox(g, now) +
        (nowNight && !g.locked ? "\n\n🌙 Ekhon raat er shomoy, tai group ekhoni off hoye jabe." : "") +
        `\n\n✎ Shomoy bodlate: .setgcoff 12:00  •  .setgcon 10:00` + warn,
    );
    tick();
    return;
  }

  if (action === "off") {
    if (!g.enabled) return reply(message, "⚠️ Night GC ti bondho-i ache!");
    g.enabled = false; mirrorDb(message, jid, false);
    const wasLocked = g.locked;
    if (wasLocked && sock && (await setLock(sock, jid, false)) === true) g.locked = false;
    save();
    return reply(message, "🔴 Night GC bondho kora hoyeche" + (wasLocked ? " ebong group khule dewa hoyeche." : "."));
  }

  if (action === "status") return reply(message, statusBox(g, now) + `\n_⚡ ${FOOTER}_`);

  if (action === "debug") {
    const adm = await botIsAdmin(sock, jid);
    const e = lastErr.get(jid);
    return reply(
      message,
      `🔎 *Night GC debug*\n` +
        `• Socket: ${SOCK ? "ache" : "NEI"}${lastSkip ? " (" + lastSkip + ")" : ""}\n` +
        `• Last tick: ${lastTick ? Math.round((Date.now() - lastTick) / 1000) + "s age" : "ekbar-o chole ni"}\n` +
        `• Timer: ${globalThis.__nightgcTimer ? "chalu" : "nei"}\n` +
        `• Bot admin: ${adm === null ? "jani na" : adm ? "Yes ✅" : "NO ❌"}\n` +
        `• Ekhon (Dhaka): ${fmt12(toHHMM(now.min))}\n` +
        `• Raat window: ${fmt12(offOf(g))} → ${fmt12(onOf(g))} | ekhon raat? ${inNight(g, now.min) ? "Hya" : "Na"}\n` +
        `• Enabled: ${g.enabled ? "Yes" : "No"} | Locked(bot er hishabe): ${g.locked ? "Yes" : "No"}\n` +
        `• Last error: ${e ? e.msg + " (" + Math.round((Date.now() - e.at) / 1000) + "s age)" : "nai"}`,
    );
  }

  if (action === "test") {
    await announceNight(sock, jid, g);
    await announceMorning(sock, jid, g);
    return;
  }

  return reply(
    message,
    `📌 *Usage:*\n👉 .nightgc on\n👉 .nightgc off\n👉 .nightgc status\n👉 .nightgc test  (message preview)\n👉 .gcpic on / off  (message er sathe pic)\n👉 .setgcoff 12:00  (raat e group off)\n👉 .setgcon 10:00  (shokale group on)`,
  );
});

// ═════════════ .gcpic ═════════════
Module({
  command: "gcpic",
  aliases: ["nightpic", "gcimage"],
  package: "group",
  description: "Good Night/Morning message er sathe pic on/off: .gcpic on | off",
})(async (message, match) => {
  SOCK = sockOf(message) || SOCK;
  if (!message.isGroup) return reply(message, theme?.isGroup || "🚫 Eta shudhu group e byabohar kora jabe!");
  if (!(await canManage(message))) return reply(message, theme?.isAdmin || "🚫 Shudhu group admin ra byabohar korte parben!");
  const g = grp(message.from);
  const a = String(match || "").trim().split(/\s+/)[0]?.toLowerCase();
  const noPicSet = !NIGHT_PIC_URL && !MORNING_PIC_URL;

  if (a === "off") {
    g.pic = false; save();
    return reply(message, "🔴 *Pic OFF* — ekhon theke Good Night / Good Morning message e pic jabe na (shudhu lekha ar button).\n\nAbar chalu korte: .gcpic on");
  }
  if (a === "on") {
    g.pic = true; save();
    return reply(
      message,
      "🟢 *Pic ON* — Good Night / Good Morning message e pic jabe." +
        (noPicSet ? "\n\n⚠️ Kintu code e ekhono kono pic URL deya nai (NIGHT_PIC_URL / MORNING_PIC_URL), tai pic jabe na." : ""),
    );
  }
  return reply(
    message,
    `🖼 *Pic ekhon:* ${picOn(g) ? "🟢 ON" : "🔴 OFF"}\n\n📌 *Usage:*\n👉 .gcpic on\n👉 .gcpic off` +
      (noPicSet ? "\n\n⚠️ Code e ekhono pic URL deya nai (NIGHT_PIC_URL / MORNING_PIC_URL)." : ""),
  );
});

// ═════════════ .setgcoff / .setgcon ═════════════
function setTimeCmd(kind) {
  const isOff = kind === "off";
  return async (message, match) => {
    SOCK = sockOf(message) || SOCK;
    if (!message.isGroup) return reply(message, theme?.isGroup || "🚫 Eta shudhu group e byabohar kora jabe!");
    if (!(await canManage(message))) return reply(message, theme?.isAdmin || "🚫 Shudhu group admin ra byabohar korte parben!");
    const g = grp(message.from);
    const cmd = isOff ? ".setgcoff" : ".setgcon";
    const arg = String(match || "").trim().toLowerCase();

    if (!arg) {
      return reply(
        message,
        `📌 *Usage:* ${cmd} ${isOff ? "12:00" : "10:00"}\n\n` +
          (isOff
            ? "Raat er je shomoy e group off hobe.\nExample: .setgcoff 12:00 (raat 12 ta), .setgcoff 11:30pm, .setgcoff 1:00 (rat 1 ta)"
            : "Shokaler je shomoy e group on hobe.\nExample: .setgcon 10:00, .setgcon 7:30am, .setgcon 9.15") +
          `\n\nEkhon: 🌙 ${fmt12(offOf(g))}  •  🌅 ${fmt12(onOf(g))}\nDefault e fire jete: ${cmd} reset`,
      );
    }

    if (arg === "reset") {
      g[isOff ? "off" : "on"] = null; save();
      return reply(message, `♻️ ${isOff ? "Off" : "On"} time default e fire gelo: ${fmt12(isOff ? DEFAULT_OFF : DEFAULT_ON)}`);
    }

    const t = parseTime(arg, kind);
    if (!t) return reply(message, `❌ Shomoy "${arg}" bujhi nai.\nExample: ${cmd} ${isOff ? "12:00" : "10:20"}  ba  ${isOff ? "11:30pm" : "7am"}`);

    const other = isOff ? onOf(g) : offOf(g);
    if (t === other) return reply(message, "❌ Off ar On er shomoy ek hote parbe na.");

    g[isOff ? "off" : "on"] = t; save();
    const now = dhakaNow();
    tick();
    return reply(
      message,
      `✅ ${isOff ? "🌙 *Group Off*" : "🌅 *Group On*"} shomoy set hoyeche: *${fmt12(t)}*\n\n` +
        statusBox(g, now) +
        (g.enabled ? "" : "\n\n⚠️ System ekhono bondho. Chalu korte: .nightgc on"),
    );
  };
}
Module({
  command: "setgcoff",
  aliases: ["setnightoff", "gcoff"],
  package: "group",
  description: "Raat e group koyta e off hobe: .setgcoff 12:00",
})(setTimeCmd("off"));
Module({
  command: "setgcon",
  aliases: ["setmorningon", "gcon"],
  package: "group",
  description: "Shokale group koyta e on hobe: .setgcon 10:00",
})(setTimeCmd("on"));

// ═════════════ BACKGROUND (live socket dhore rakhe) ═════════════
Module({
  on: "message",
  package: "group",
  description: "Night GC: live socket dhore rakhe",
})(async (message) => {
  const s = sockOf(message);
  if (s) SOCK = s;
});

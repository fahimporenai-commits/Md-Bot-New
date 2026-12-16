// plugins/<folder>/video3.js
// ─────────────────────────────────────────────────────────────
//  VIDEO3 — ক্যাটাগরি অনুযায়ী ভিডিও
//
//  ভিডিও রাখার জায়গা — plugins এর ঠিক নিচে video3 ফোল্ডার:
//     plugins/fahim/video3.js   ← এই কোড
//     plugins/video3/           ← ভিডিও ফোল্ডার (এটা না থাকলে video3.js এর পাশেরটা ধরে)
//       osish/        ← একেকটা ফোল্ডার = একেকটা ক্যাটাগরি
//         ei-video.mp4
//         amar-poshondo.mp4
//       funny/
//         ...
//
//  .video3                      → ক্যাটাগরির বাটন-মেনু (ছবিসহ)। বাটনে ক্লিক = ওই ক্যাটাগরির র‍্যান্ডম ভিডিও
//  .video3 osish                → osish থেকে র‍্যান্ডম ভিডিও
//  .video3 osish 2              → osish এর ২ নম্বর ভিডিও
//  .allvideo3                   → সব ক্যাটাগরি + ভিডিওর নাম সহ পুরো মেনু
//  .addvideo3 osish [নাম]       → ভিডিওতে reply দিয়ে লিখুন, osish ফোল্ডারে সেভ হবে (নাম না দিলে আসল নামেই)
//  .delvideo3 osish [নাম/নম্বর] → ভিডিও মুছুন (শুধু নাম দিলে ক্যাটাগরি দেখায়)
//
//  ভিডিও হালকা রাখুন: ছোট (৬০ সেকেন্ডের কম) ও কম সাইজ (৫০MB এর কম)।
//  বড় ভিডিও বটকে ধীর করে, তাই বড় ফাইল নিজে থেকেই বাদ পড়ে।
// ─────────────────────────────────────────────────────────────
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Module } from "../../lib/plugins.js";
import gifted from "gifted-btns";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ── সেটিংস ───────────────────────────────────────────────────
const BOT_NAME = "χ-♡—͞𝐅𝐚𝐡𝐢𝐦 𝐁ᴏᴛ 🌻";
const FOOTER = "Powered by Fahim Bbz 🤧❤️‍🩹";
const BOT_PIC_URL =
  "https://i.postimg.cc/s2z523MZ/IMG-20261215-115929-790.jpg";
// ভিডিও ফোল্ডার খোঁজার জায়গা (যেটায় ভিডিও পায় সেটাই নেয়):
const ROOT_CANDIDATES = [
  path.join(__dirname, "..", "video3"), // plugins/video3
  path.join(__dirname, "video3"), // plugins/fahim/video3
  path.join(process.cwd(), "plugins", "video3"),
  path.join(process.cwd(), "video3"), // বটের রুট ফোল্ডারে video3
];
const MAX_MB = 50; // এর বেশি সাইজের ভিডিও পাঠানো/সেভ হবে না (ফাইল স্ট্রিম হয়, তাই ৫০MB পর্যন্ত বটে চাপ পড়ে না)
const MAX_SECONDS = 60; // এর বেশি লম্বা ভিডিও সেভ হবে না
const MAX_BUTTON_CATS = 6; // এর বেশি ক্যাটাগরি হলে বাটনের বদলে লিস্ট (এক বাটনে সব)
const CLICK_COOLDOWN_MS = 2500; // এক চ্যাটে খুব ঘনঘন ক্লিক আটকাতে
const EXTS = new Set([".mp4", ".mkv", ".webm", ".mov", ".3gp"]);
// ─────────────────────────────────────────────────────────────


const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bn = (n) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
const pretty = (s) =>
  s.replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();
const safeName = (s) =>
  s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);

// ── ফোল্ডার স্ক্যান (৮ সেকেন্ড ক্যাশ — প্রতিবার ডিস্ক পড়ে না) ──
let _cache = null;
let _cacheAt = 0;
let ROOT = ROOT_CANDIDATES[0];
let REPORT = []; // ডিবাগের জন্য: কী কী পাওয়া গেল / বাদ গেল

function scanRoot(root, report) {
  const cats = [];
  let dirs = [];
  try {
    dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {}
  for (const d of dirs.sort((a, b) => a.name.localeCompare(b.name))) {
    const dir = path.join(root, d.name);
    const videos = [];
    let files = [];
    try { files = fs.readdirSync(dir); } catch {}
    for (const f of files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
      const ext = path.extname(f).toLowerCase();
      if (!EXTS.has(ext)) {
        report.push(`  ⚠️ ${d.name}/${f} — ভিডিও ফরম্যাট নয় (${ext || "এক্সটেনশন নেই"})`);
        continue;
      }
      const full = path.join(dir, f);
      let size = 0;
      try { size = fs.statSync(full).size; } catch { continue; }
      if (size > MAX_MB * 1024 * 1024) {
        report.push(`  ⚠️ ${d.name}/${f} — ${(size / 1048576).toFixed(1)}MB, ${MAX_MB}MB এর বেশি তাই বাদ`);
        continue;
      }
      videos.push({ file: f, full, name: pretty(path.basename(f, ext)), size });
    }
    if (videos.length) cats.push({ key: d.name, title: pretty(d.name), videos });
    else report.push(`  ⚠️ ${d.name}/ — ভেতরে ব্যবহারযোগ্য ভিডিও নেই`);
  }
  return cats;
}

function scan(force = false) {
  if (!force && _cache && Date.now() - _cacheAt < 8000) return _cache;
  const report = [];
  let found = null;
  for (const root of ROOT_CANDIDATES) {
    const exists = fs.existsSync(root);
    report.push(`${exists ? "📁" : "✖️"} ${root}`);
    if (!exists) continue;
    const r = [];
    const cats = scanRoot(root, r);
    report.push(...r);
    if (cats.length && !found) { found = { root, cats }; }
  }
  if (found) ROOT = found.root;
  else ROOT = ROOT_CANDIDATES.find((p) => fs.existsSync(p)) || ROOT_CANDIDATES[0];
  REPORT = report;
  _cache = found ? found.cats : [];
  _cacheAt = Date.now();
  return _cache;
}
const findCat = (q) => {
  const cats = scan();
  const s = String(q || "").trim().toLowerCase();
  if (!s) return null;
  return (
    cats.find((c) => c.key.toLowerCase() === s || c.title.toLowerCase() === s) ||
    cats.find((c) => c.key.toLowerCase().startsWith(s) || c.title.toLowerCase().startsWith(s)) ||
    null
  );
};

// ── র‍্যান্ডম (একই ভিডিও পরপর আসবে না; সব দেখানো শেষ হলে আবার শুরু) ──
const bags = new Map(); // chat|cat → বাকি ভিডিওর index
function nextRandom(chat, cat) {
  const k = chat + "|" + cat.key;
  let bag = bags.get(k) || [];
  bag = bag.filter((i) => i < cat.videos.length);
  if (!bag.length) {
    bag = cat.videos.map((_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  const idx = bag.pop();
  bags.set(k, bag);
  return idx;
}

// ── ছবি (একবার নামিয়ে JPEG করে ক্যাশ) ─────────────────────────
let picCache;
async function getPic() {
  if (picCache !== undefined) return picCache;
  picCache = null;
  try {
    const res = await fetch(BOT_PIC_URL);
    if (!res.ok) return picCache;
    let buf = Buffer.from(await res.arrayBuffer());
    try {
      const { Jimp, JimpMime } = await import("jimp");
      const img = await Jimp.read(buf);
      if (img.width > 720) img.resize({ w: 720 });
      buf = await img.getBuffer(JimpMime.jpeg, { quality: 85 });
    } catch {}
    picCache = buf;
  } catch {}
  return picCache;
}

// ── বাটন সহ মেসেজ পাঠানো (ছবি না এলেও লেখা+বাটন যাবেই) ────────
async function sendBtns(sock, jid, { title, text, buttons, withPic = true }) {
  const { sendButtons } = gifted;
  const base = { title: title || BOT_NAME, text, footer: FOOTER, buttons };
  if (withPic) {
    const pic = await getPic();
    const tries = [pic ? { buffer: pic } : null, { url: BOT_PIC_URL }].filter(Boolean);
    for (const image of tries) {
      try {
        return await sendButtons(sock, jid, { ...base, image });
      } catch (e) {
        console.error("[video3] header pic failed:", e?.message);
      }
    }
  }
  return await sendButtons(sock, jid, base);
}

// gifted-btns এ ক্লিক-করা বাটন এই আকারে দিতে হয়: { id, text }
const quick = (text, id) => ({ id, text });

// ═════════════ স্টাইল (মেইন menu র মতো) ═════════════
const SC = {a:"ᴀ",b:"ʙ",c:"ᴄ",d:"ᴅ",e:"ᴇ",f:"ꜰ",g:"ɢ",h:"ʜ",i:"ɪ",j:"ᴊ",k:"ᴋ",l:"ʟ",m:"ᴍ",n:"ɴ",o:"ᴏ",p:"ᴘ",q:"ǫ",r:"ʀ",s:"s",t:"ᴛ",u:"ᴜ",v:"ᴠ",w:"ᴡ",x:"x",y:"ʏ",z:"ᴢ"};
const sc = (s = "") => String(s).split("").map((ch) => SC[ch.toLowerCase()] || ch).join("");

// ═════════════ ক্যাটাগরি মেনু ═════════════
async function sendCategoryMenu(message) {
  const sock = message.conn;
  const jid = message.from;
  const cats = scan(true);
  if (!cats.length) {
    return message.send(
      "⚠️ No category / video found.\n\nSearched here:\n" +
        REPORT.join("\n") +
        "\n\nPut category folders with .mp4 videos inside the `video3` folder, or reply to a video with `.addvideo3 category`.",
    );
  }
  const total = cats.reduce((a, c) => a + c.videos.length, 0);
  const lines = cats.map((c) => ` *│ 𓋜* ${sc(c.title)}  ➜  ${c.videos.length}`);
  const text =
    `*╭─── ✧ ${BOT_NAME} ✧ ───╮*\n` +
    `*│ 🎬 ${sc("video menu")}*\n` +
    `*│ 📂 ${sc("categories")} :* ${cats.length}\n` +
    `*│ 🎞 ${sc("total videos")} :* ${total}\n` +
    `*╰─────────── 𓋜 ───────────╯*\n\n` +
    `*╭────❒ ${sc("categories")} 𓋜 ❒*\n` +
    lines.join("\n") +
    `\n *╰─────────────❒*\n\n` +
    `👇 Tap a button to get a random video`;

  let buttons;
  if (cats.length <= MAX_BUTTON_CATS) {
    buttons = [
      ...cats.map((c) => quick(`📂 ${c.title} (${c.videos.length})`.slice(0, 40), `v3:cat:${c.key}`)),
      quick("🎞 AllVideo Menu", "v3:all"),
    ];
  } else {
    buttons = [
      {
        name: "single_select",
        buttonParamsJson: JSON.stringify({
          title: "📂 Select Category",
          sections: [
            {
              title: "Categories",
              rows: cats.slice(0, 40).map((c) => ({
                title: c.title.slice(0, 24),
                description: `${c.videos.length} videos`,
                id: `v3:cat:${c.key}`,
              })),
            },
            {
              title: "More",
              rows: [{ title: "🎞 AllVideo Menu", description: "All categories & video names", id: "v3:all" }],
            },
          ],
        }),
      },
    ];
  }
  try {
    return await sendBtns(sock, jid, { text, buttons });
  } catch (e) {
    console.error("[video3] menu send failed, fallback:", e?.message);
    const simple = [
      ...cats.slice(0, 8).map((c) => quick(`📂 ${c.title}`.slice(0, 40), `v3:cat:${c.key}`)),
      quick("🎞 AllVideo Menu", "v3:all"),
    ];
    try {
      return await sendBtns(sock, jid, { text, buttons: simple });
    } catch (e2) {
      console.error("[video3] buttons failed, text fallback:", e2?.message);
      return await message.send(
        text.replace("👇 Tap a button to get a random video", "") +
          "\nSend: `.video3 category-name`\nAll names: `.allvideo3`",
      );
    }
  }
}

// ═════════════ ভিডিও পাঠানো ═════════════
// শুধু ভিডিও + ক্যাপশন যাবে (আলাদা success মেসেজ/বাটন নেই)
async function sendVideo(sock, jid, cat, idx, quoted) {
  const v = cat.videos[idx];
  if (!v || !fs.existsSync(v.full)) throw new Error("Video file not found");
  const caption =
    `🎬 *${v.name}*\n\n` +
    `📂 ${sc("category")} : ${cat.title}\n` +
    `🎞 ${sc("total")} : ${cat.videos.length} videos\n` +
    `🔢 ${sc("video no")} : ${idx + 1}\n\n` +
    `${BOT_NAME}`;
  // ফাইল পথ দিলে Baileys স্ট্রিম করে — পুরো ভিডিও RAM এ ঢোকে না
  await sock.sendMessage(
    jid,
    { video: { url: v.full }, mimetype: "video/mp4", caption },
    quoted ? { quoted } : undefined,
  );
}

async function sendRandomFromCategory(message, cat) {
  const idx = nextRandom(message.from, cat);
  await sendVideo(message.conn, message.from, cat, idx);
}

// ═════════════ AllVideo মেনু (মেইন menu র স্টাইলে) ═════════════
async function sendAllMenu(message) {
  const sock = message.conn;
  const jid = message.from;
  const cats = scan(true);
  if (!cats.length) return message.send("⚠️ No videos found.");
  const total = cats.reduce((a, c) => a + c.videos.length, 0);

  const head =
    `*╭─── ✧ ${BOT_NAME} ✧ ───╮*\n` +
    `*│ 🎞 ${sc("all video menu")}*\n` +
    `*│ 📂 ${sc("categories")} :* ${cats.length}\n` +
    `*│ 🎬 ${sc("total videos")} :* ${total}\n` +
    `*│ 💡 ${sc("get video")} :* .video3 <category> <no>\n` +
    `*╰─────────── 𓋜 ───────────╯*\n` +
    `*♡︎•━━━—͞𝐅𝐚𝐡𝐢𝐦 𝐁𝐛𝐳━━━•♡*\n`;

  const blocks = cats.map((c) => {
    const items = c.videos.map((v, i) => ` │ 𓋜 ${i + 1}. ${sc(v.name)}`).join("\n");
    return `\n *╭────❒ ${sc(c.title)} 𓋜 ❒*\n${items}\n *╰─────────────❒*\n`;
  });

  const chunks = [];
  let cur = head;
  for (const b of blocks) {
    if ((cur + b).length > 3200) {
      chunks.push(cur);
      cur = "";
    }
    cur += b;
  }
  if (cur.trim()) chunks.push(cur);

  for (let i = 0; i < chunks.length - 1; i++) {
    await message.send(chunks[i]);
    await sleep(500);
  }
  const buttons = [
    ...cats.slice(0, 5).map((c) => quick(`▶️ ${c.title}`.slice(0, 40), `v3:cat:${c.key}`)),
    quick("📂 Category Menu", "v3:menu"),
  ].slice(0, 6);
  try {
    return await sendBtns(sock, jid, { text: chunks[chunks.length - 1], buttons });
  } catch (e) {
    console.error("[video3] all-menu buttons failed:", e?.message);
    return await message.send(chunks[chunks.length - 1]);
  }
}

// ═════════════ .video3 ═════════════
Module({
  command: "video3",
  aliases: ["vdo", "videomenu"],
  package: "media",
  description: "ক্যাটাগরি অনুযায়ী ভিডিও মেনু (.video3 / .video3 ক্যাটাগরি [নম্বর])",
})(async (message, match) => {
  try {
    const arg = String(match || "").trim();
    if (arg.toLowerCase() === "debug") {
      scan(true);
      return message.send("🔎 *video3 debug*\n\n" + REPORT.join("\n") + `\n\n✅ Using: ${ROOT}`);
    }
    if (!arg) {
      try { await message.react("🎬"); } catch {}
      return await sendCategoryMenu(message);
    }
    const parts = arg.split(/\s+/);
    const last = parts[parts.length - 1];
    const hasNum = parts.length > 1 && /^\d+$/.test(last);
    const cat = findCat(hasNum ? parts.slice(0, -1).join(" ") : arg);
    if (!cat) {
      return message.send(`❌ No category named "${arg}".\nSend \`.video3\` to see the menu.`);
    }
    if (hasNum) {
      const n = parseInt(last);
      if (n < 1 || n > cat.videos.length) {
        return message.send(`⚠️ ${cat.title} has videos 1 to ${cat.videos.length}.`);
      }
      return await sendVideo(message.conn, message.from, cat, n - 1);
    }
    return await sendRandomFromCategory(message, cat);
  } catch (e) {
    console.error("[video3]", e);
    return message.send("❌ Could not send video: " + (e?.message || e));
  }
});

Module({
  command: "allvideo3",
  aliases: ["allvideo"],
  package: "media",
  description: "সব ক্যাটাগরি ও ভিডিওর নাম সহ পুরো মেনু",
})(async (message) => {
  try {
    return await sendAllMenu(message);
  } catch (e) {
    console.error("[allvideo3]", e);
  }
});

// ═════════════ বাটনে ক্লিক ধরা ═════════════
function clickId(m) {
  const raw = m?.message ? m : m?.data || m?.raw || m;
  let c = raw?.message;
  for (let i = 0; i < 3 && c; i++) {
    c = c.ephemeralMessage?.message || c.viewOnceMessage?.message || c;
  }
  if (!c) return String(m?.body || "");
  const nf = c.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
  if (nf) {
    try {
      const id = JSON.parse(nf)?.id;
      if (id) return String(id);
    } catch {}
  }
  return String(
    c.buttonsResponseMessage?.selectedButtonId ||
      c.templateButtonReplyMessage?.selectedId ||
      c.listResponseMessage?.singleSelectReply?.selectedRowId ||
      m?.body ||
      "",
  );
}

const lastClick = new Map();
Module({ on: "message", light: true })(async (message) => {
  try {
    const id = clickId(message);
    if (!id.startsWith("v3:")) return;
    const jid = message.from;
    const now = Date.now();
    if (now - (lastClick.get(jid) || 0) < CLICK_COOLDOWN_MS) return;
    lastClick.set(jid, now);

    if (id === "v3:all") return await sendAllMenu(message);
    if (id === "v3:menu") return await sendCategoryMenu(message);
    if (id.startsWith("v3:cat:")) {
      const cat = findCat(id.slice(7));
      if (!cat) return message.send("❌ This category no longer exists.");
      return await sendRandomFromCategory(message, cat);
    }
  } catch (e) {
    console.error("[video3:click]", e);
    try { await message.send("❌ Could not send video: " + (e?.message || e)); } catch {}
  }
});

// ═════════════ .addvideo3 ═════════════
function unwrap(c) {
  for (let i = 0; i < 4 && c; i++) {
    const inner =
      c.ephemeralMessage?.message ||
      c.viewOnceMessage?.message ||
      c.viewOnceMessageV2?.message ||
      c.documentWithCaptionMessage?.message;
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
  return {
    key: { remoteJid: m.from, id: ci.stanzaId, participant: ci.participant, fromMe: false },
    message: unwrap(ci.quotedMessage),
  };
}

Module({
  command: "addvideo3",
  package: "media",
  description: "ভিডিওতে reply দিয়ে .addvideo3 ক্যাটাগরি [নাম] — ওই ফোল্ডারে সেভ হবে",
})(async (message, match) => {
  try {
    if (!message.isfromMe) return message.send("⚠️ Only the bot owner can add videos.");
    const q = quotedOf(message);
    const vm = q?.message?.videoMessage;
    const dm = q?.message?.documentMessage;
    if (!vm && !(dm && /video/i.test(dm.mimetype || ""))) {
      return message.send("⚠️ *Reply to a video* with:\n`.addvideo3 category video name`");
    }
    const arg = String(match || "").trim();
    if (!arg) return message.send("⚠️ Give a category name. Example: `.addvideo3 osish My Video`");

    const [catRaw, ...rest] = arg.split(/\s+/);
    const catName = safeName(catRaw).toLowerCase();
    if (!catName) return message.send("⚠️ Invalid category name.");

    const secs = Number(vm?.seconds || 0);
    const bytes = Number(vm?.fileLength || dm?.fileLength || 0);
    if (secs && secs > MAX_SECONDS) {
      return message.send(`❌ Video too long (${secs}s). Keep it under ${MAX_SECONDS}s.`);
    }
    if (bytes && bytes > MAX_MB * 1024 * 1024) {
      return message.send(`❌ Video too big (${(bytes / 1048576).toFixed(1)}MB). Keep it under ${MAX_MB}MB.`);
    }

    const { downloadMediaMessage } = await import("@whiskeysockets/baileys");
    const buf = await downloadMediaMessage(
      { key: q.key, message: q.message },
      "buffer",
      {},
      { reuploadRequest: message.conn.updateMediaMessage },
    );
    if (!buf?.length) return message.send("❌ Could not download the video, try again.");
    if (buf.length > MAX_MB * 1024 * 1024) {
      return message.send(`❌ Video is over ${MAX_MB}MB, not saved.`);
    }

    // নাম: দিলে সেটাই, না দিলে আসল ফাইলের নাম, তাও না থাকলে video_নম্বর
    scan(true);
    const dir = path.join(ROOT, catName);
    fs.mkdirSync(dir, { recursive: true });
    let base = safeName(rest.join(" "));
    if (!base && dm?.fileName) base = safeName(path.basename(dm.fileName, path.extname(dm.fileName)));
    if (!base) {
      const n = fs.readdirSync(dir).filter((f) => EXTS.has(path.extname(f).toLowerCase())).length;
      base = `video_${n + 1}`;
    }
    let file = `${base}.mp4`;
    for (let i = 2; fs.existsSync(path.join(dir, file)); i++) file = `${base} (${i}).mp4`;
    fs.writeFileSync(path.join(dir, file), buf);

    const cat = scan(true).find((c) => c.key === catName);
    try { await message.react("✅"); } catch {}
    return message.send(
      `✅ Video saved!\n\n🎬 Name: ${pretty(path.basename(file, ".mp4"))}\n📂 Category: ${pretty(catName)}\n🎞 Total in category: ${cat?.videos.length || 1}`,
    );
  } catch (e) {
    console.error("[addvideo3]", e);
    return message.send("❌ addvideo3 error: " + (e?.message || e));
  }
});

// ═════════════ .delvideo3 ═════════════
Module({
  command: "delvideo3",
  package: "media",
  description: "ভিডিও মুছুন: .delvideo3 ক্যাটাগরি নাম/নম্বর (শুধু ক্যাটাগরি দিলে লিস্ট দেখায়)",
})(async (message, match) => {
  try {
    if (!message.isfromMe) return message.send("⚠️ Only the bot owner can delete videos.");
    const arg = String(match || "").trim();
    if (!arg) return message.send("Usage: `.delvideo3 category number` or `.delvideo3 category all`");
    const [catRaw, ...rest] = arg.split(/\s+/);
    const cat = findCat(catRaw);
    if (!cat) return message.send("❌ No category with that name.");
    const which = rest.join(" ").trim();
    if (!which) {
      return message.send(
        `📂 *${cat.title}*\n` + cat.videos.map((v, i) => `${i + 1}. ${v.name}`).join("\n") +
          `\n\nTo delete: \`.delvideo3 ${cat.key} number\` (or all)`,
      );
    }
    let targets;
    if (which.toLowerCase() === "all") targets = cat.videos;
    else if (/^\d+$/.test(which)) targets = [cat.videos[parseInt(which) - 1]].filter(Boolean);
    else targets = cat.videos.filter((v) => v.name.toLowerCase() === pretty(which).toLowerCase());
    if (!targets.length) return message.send("❌ Video not found.");
    for (const v of targets) { try { fs.unlinkSync(v.full); } catch {} }
    const left = scan(true).find((c) => c.key === cat.key)?.videos.length || 0;
    return message.send(`🗑️ ${targets.length} video(s) deleted!\n📂 ${cat.title} remaining: ${left}`);
  } catch (e) {
    console.error("[delvideo3]", e);
  }
});

import os from "os";
import fs from "fs";
import { fileURLToPath } from "url";
import path from "path";
import gifted from "gifted-btns";
import { Jimp, JimpMime } from "jimp";
import { db } from "../../lib/client.js";
import { Module, getCommands } from "../../lib/plugins.js";
import { getRandomPhoto } from "../bin/menu_img.js";
import config from "../../config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const videoPath = path.join(__dirname, "bin", "menu.mp4");
const name = "χ-♡—͞𝐅𝐚𝐡𝐢𝐦 𝐁ᴏᴛ 🌻";

// Candidate paths for local tagall.mp4
const CANDIDATE_VIDEO_PATHS = [
  path.join(__dirname, "bin", "menu.mp4"),
  path.join(__dirname, "..", "bin", "menu.mp4"),
  path.join(process.cwd(), "bin", "menu.mp4"),
];

// ====== LINKS & BOT PHOTO ======
const WA_CHANNEL_URL =
  process.env.WA_CHANNEL_LINK ||
  "https://whatsapp.com/channel/0029VbDLv0h1dAw6SRSiPr30";
const TELEGRAM_PAIR_URL =
  process.env.TG_GROUP_LINK || "https://t.me/fahim_md_bot1";
// ছবি কীভাবে যাবে:
//   "header"   → ছবি বাটনওয়ালা মেসেজের মাথায় (একই মেসেজে)
//   "separate" → আগে ছবি (আলাদা মেসেজ), তার নিচে বাটনসহ menu — ছবি আসবেই
// header-এ ছবি না এলে এটা "separate" করে দিন
const PIC_MODE = "header";
const BOT_PIC_URL =
  "https://i.postimg.cc/MTf9pqd7/IMG-20261212-160346.png";
// ===============================

const SMALL_CAPS_MAP = {
  a: "ᴀ",
  b: "ʙ",
  c: "ᴄ",
  d: "ᴅ",
  e: "ᴇ",
  f: "ꜰ",
  g: "ɢ",
  h: "ʜ",
  i: "ɪ",
  j: "ᴊ",
  k: "ᴋ",
  l: "ʟ",
  m: "ᴍ",
  n: "ɴ",
  o: "ᴏ",
  p: "ᴘ",
  q: "ǫ",
  r: "ʀ",
  s: "s",
  t: "ᴛ",
  u: "ᴜ",
  v: "ᴠ",
  w: "ᴡ",
  x: "x",
  y: "ʏ",
  z: "ᴢ",
};

function toSmallCaps(str = "") {
  return String(str || "")
    .split("")
    .map((ch) => {
      const lower = ch.toLowerCase();
      return SMALL_CAPS_MAP[lower] || ch;
    })
    .join("");
}

const runtime = (secs) => {
  const pad = (s) => s.toString().padStart(2, "0");
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  return `${pad(h)}h ${pad(m)}m ${pad(s)}s`;
};
const readMore = String.fromCharCode(8206).repeat(4001);

// Normalize whatever alias field a plugin used into a clean array
function getAliases(cmd) {
  const raw = cmd.aliases ?? cmd.alias ?? cmd.aliasses ?? cmd.aka ?? [];
  const arr = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return arr.filter(Boolean).map((a) => a.toString());
}

// Build grouped commands from current plugin list (uses snapshot getter)
function buildGroupedCommands() {
  const cmds = getCommands();
  return cmds
    .filter((cmd) => cmd && cmd.command && cmd.command !== "undefined")
    .filter((cmd) => cmd.dontaddmenu !== true && cmd.dontaddmenu !== "true")
    .reduce((acc, cmd) => {
      const pkg = (cmd.package || "uncategorized").toString().toLowerCase();
      if (!acc[pkg]) acc[pkg] = [];
      acc[pkg].push({
        command: cmd.command,
        aliases: getAliases(cmd),
        description: cmd.description || "",
      });
      return acc;
    }, {});
}

// Styled command line with small-caps font + 𓋜 symbol
function formatCmdLine(entry) {
  const styledCmd = toSmallCaps(entry.command);
  return ` │ 𓋜 ${styledCmd}`;
}

async function fetchImageBuffer(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const ab = await res.arrayBuffer();
    return Buffer.from(ab);
  } catch {
    return null;
  }
}

// ছবি একবার নামিয়ে JPEG করে মনে রাখে (PNG/বড় ছবি অনেক সময় হেডারে আসে না)
let picCache = null;
async function getMenuPic() {
  if (picCache) return picCache;
  const raw = await fetchImageBuffer(BOT_PIC_URL);
  if (!raw) return null;
  try {
    const img = await Jimp.read(raw);
    if (img.width > 720) img.resize({ w: 720 });
    picCache = await img.getBuffer(JimpMime.jpeg, { quality: 85 });
  } catch (e) {
    console.error("[menu] pic convert error:", e?.message);
    picCache = raw;
  }
  return picCache;
}

// ✅ ছবি + বাটন সহ menu
async function sendMenuWithButtons(message, menuText) {
  const { sendButtons } = gifted;
  const sock = message.client || message.conn;
  const targetJid =
    message.jid || message.key?.remoteJid || message.chat || message.from;

  if (!targetJid) {
    throw new Error("Could not resolve chat JID");
  }

  const urlButtons = [
    {
      name: "cta_url",
      buttonParamsJson: JSON.stringify({
        display_text: "📢 𝘝ɪᴇᴡ ᑕнαɴɴᴇʟ",
        url: WA_CHANNEL_URL,
      }),
    },
    {
      name: "cta_url",
      buttonParamsJson: JSON.stringify({
        display_text: "🤖𝐓ɢ 𝐏ᴀɪʀ 𝐆ʀᴏᴜᴩ 𝐋ɪɴᴋ",
        url: TELEGRAM_PAIR_URL,
      }),
    },
  ];

  const base = {
    title: name,
    text: menuText,
    footer: "𝘗ᴏᴡᴇʀᴇᴅ 𝚋𝚢 𝐅αнιм 𝐁ʙᴢ 🤧❤️‍🩹",
    buttons: urlButtons,
  };

  const pic = await getMenuPic();

  // আলাদা ছবি পাঠানোর ফাংশন (সাধারণ image মেসেজ — এটা সবসময় কাজ করে)
  const sendPicAlone = () =>
    pic
      ? sock.sendMessage(targetJid, { image: pic, caption: `*${name}*` })
      : Promise.resolve();

  if (PIC_MODE === "separate") {
    await sendPicAlone();
    return await sendButtons(sock, targetJid, base);
  }

  // header মোড: gifted-btns-এ ছবি দিতে হয় { buffer } বা { url } আকারে
  // (আগে সরাসরি Buffer দিচ্ছিলেন — লাইব্রেরি ওটা চুপচাপ বাদ দিত, তাই ছবি আসত না)
  const candidates = [pic ? { buffer: pic } : null, { url: BOT_PIC_URL }].filter(Boolean);
  for (const image of candidates) {
    try {
      return await sendButtons(sock, targetJid, { ...base, image });
    } catch (e) {
      console.error("[menu] header image failed:", Object.keys(image)[0], "-", e?.message);
    }
  }

  // শেষ ভরসা: ছবি আলাদা, তারপর বাটনসহ লেখা
  await sendPicAlone();
  return await sendButtons(sock, targetJid, base);
}

// Telegram pair button/command handler
Module({
  command: "tgpair",
  aliases: ["telepair", "telegrampair"],
  package: "general",
  description: "Get Telegram pair bot link",
})(async (message) => {
  await message.conn.sendMessage(message.from, {
    text: `🤖 *ᴛᴇʟᴇɢʀᴀᴍ ᴘᴀɪʀ ʟɪɴᴋ* 𓋜\n\n🔗 ${TELEGRAM_PAIR_URL}`,
  });
});

// Menu command
Module({
  command: "menu",
  package: "general",
  description: "Show all commands or a specific package",
})(async (message, match) => {
  try {
    await message.react("📜");
    const time = new Date().toLocaleTimeString("en-ZA", {
      timeZone: "Africa/Johannesburg",
    });
    const isPublic = db.get(message.botnum, "mode", true) === true;
    const userName = message.pushName || "User";
    const usedGB = ((os.totalmem() - os.freemem()) / 1073741824).toFixed(2);
    const totGB = (os.totalmem() / 1073741824).toFixed(2);
    const ram = `${usedGB} / ${totGB} GB`;

    // Build grouped commands
    const grouped = buildGroupedCommands();
    const categories = Object.keys(grouped).sort();
    const totalCmds = Object.values(grouped).reduce(
      (n, arr) => n + arr.length,
      0,
    );
    let _cmd_st = "";

    if (match && grouped[match.toLowerCase()]) {
      const pack = match.toLowerCase();
      const styledPack = toSmallCaps(pack);
      _cmd_st += `\n *╭────❒ ${styledPack} 𓋜 ❒*\n`;
      grouped[pack]
        .sort((a, b) => a.command.localeCompare(b.command))
        .forEach((entry) => {
          _cmd_st += `${formatCmdLine(entry)}\n`;
        });
      _cmd_st += ` *╰─────────────❒*\n`;
    } else {
      _cmd_st += `
*╭─── ✧ ${name} 
*│ 💗 𝐔ᴘᴛɪᴍᴇ    :* ${runtime(process.uptime())}
*│ 🫦 𝐌ᴏᴅᴇ      :* ${isPublic ? "PUBLIC ❤️‍🩹" : "PRIVATE 🫣"}
*│ 👀 𝐏ʀᴇꜰɪx    :* ${config.prefix}
*│ 🧰 𝐓ᴏᴛᴀʟ ᴄᴍᴅ :* ${totalCmds}
*│ 🔖 𝐑ᴀᴍ       :* ${ram}
*│ 🥹 𝐓ɪᴍᴇ      :* ${time}
*│ 🌻 𝐔sᴇʀ      :* ${userName}
*╰─────────── 𓋜
${readMore}
*♡︎•━━━—͞𝐅𝐚𝐡𝐢𝐦 𝐁𝐛𝐳━━━•♡*
`;
      if (match && !grouped[match.toLowerCase()]) {
        _cmd_st += `\n🍌 *Package not found: ${match}*\n\n`;
        _cmd_st += `*Available Packages*:\n`;
        categories.forEach((cat) => {
          _cmd_st += ` *├◈ ${toSmallCaps(cat)} 𓋜*\n`;
        });
      } else {
        for (const cat of categories) {
          const styledCat = toSmallCaps(cat);
          _cmd_st += `\n *╭────❒ ${styledCat} 𓋜 ❒*\n`;
          grouped[cat]
            .sort((a, b) => a.command.localeCompare(b.command))
            .forEach((entry) => {
              _cmd_st += `${formatCmdLine(entry)}\n`;
            });
          _cmd_st += ` *╰─────────────❒*\n`;
        }
      }
    }

    await sendMenuWithButtons(message, _cmd_st);
  } catch (err) {
    console.error("❌ Menu command error:", err);
    await message.conn.sendMessage(message.from, {
      text: `❌ Error: ${err?.message || err}`,
    });
  }
});

// List command
Module({
  command: "list",
  package: "general",
  description: "List all available commands with aliases & description",
})(async (message) => {
  try {
    const grouped = buildGroupedCommands();
    const categories = Object.keys(grouped).sort();

    const totalCmds = Object.values(grouped).reduce(
      (n, arr) => n + arr.length,
      0,
    );

    let out = `
*╭─── ✧ ${name} • ʟɪsᴛ ✧ ───╮*
*│ 📦 ᴘᴀᴄᴋᴀɢᴇs  :* ${categories.length}
*│ 🔧 ᴛᴏᴛᴀʟ ᴄᴍᴅ :* ${totalCmds}
*│ 👀 ᴘʀᴇꜰɪx    :* ${config.prefix}
*╰─────────── 𓋜 ───────────╯*
`;

    for (const cat of categories) {
      out += `\n *╭────❒ ${toSmallCaps(cat)} 𓋜 ❒*\n`;
      grouped[cat]
        .sort((a, b) => a.command.localeCompare(b.command))
        .forEach((entry) => {
          out += ` * │ 𓋜 ${config.prefix}${toSmallCaps(entry.command)}*\n`;
          if (entry.aliases.length) {
            out += ` *┆   ↳* \`${entry.aliases.join(", ")}\`\n`;
          }
          if (entry.description) {
            out += ` *┆   ${entry.description}*\n`;
          }
        });
      out += ` *╰─────────────❒*\n`;
    }

    out += `\n*♡︎•━━━FAHIM━━━•♡*`;

    await message.conn.sendMessage(message.from, {
      text: out,
    });
  } catch (err) {
    console.error("❌ List command error:", err);
    await message.conn.sendMessage(message.from, {
      text: `❌ Error: ${err?.message || err}`,
    });
  }
});

// Alive command
Module({
  command: "alive",
  package: "general",
  description: "Check if bot is alive",
})(async (message) => {
  try {
    const hostname = os.hostname();
    const time = new Date().toLocaleTimeString("en-ZA", {
      timeZone: "Asia/Dhaka",
    });
    const ramUsedMB = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2);
    const uptime = process.uptime();
    const hours = Math.floor(uptime / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const seconds = Math.floor(uptime % 60);
    const ctx = `
*${name}* is online
*Time:* ${time}
*RAM Usage:* ${ramUsedMB} MB
*Uptime:* ${hours}h ${minutes}m ${seconds}s
`;
    await message.conn.sendMessage(message.from, {
      image: { url: getRandomPhoto() },
      caption: ctx,
    });
  } catch (err) {
    console.error("❌ Alive command error:", err);
    await message.conn.sendMessage(message.from, {
      text: `❌ Error: ${err?.message || err}`,
    });
  }
});

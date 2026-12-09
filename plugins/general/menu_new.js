import os from "os";
import fs from "fs";
import { fileURLToPath } from "url";
import path from "path";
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

const TELEGRAM_PAIR_URL = "https://t.me/fahim_md_bot1";
const BOT_PIC_URL =
  "https://i.postimg.cc/K83Yx2T1/file-00000000dd088207b475b168752e16c9.png";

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

// ✅ Location + buttons menu sender (Jimp v1.6.1 API)
async function sendMenuLocationButtons(sock, from, botPic, botName, menuText) {
  let thumb = Buffer.alloc(0);
  try {
    const response = await fetch(botPic);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const image = await Jimp.read(buffer);
    image.resize({ w: 300, h: 300 });
    thumb = await image.getBuffer(JimpMime.jpeg, { quality: 80 });
  } catch (e) {
    console.error("[Menu Loc] thumbnail error:", e.message);
    try {
      const blankImage = new Jimp({
        width: 300,
        height: 300,
        color: 0x00000000,
      });
      thumb = await blankImage.getBuffer(JimpMime.jpeg, { quality: 80 });
    } catch (err) {
      console.error("[Menu Loc] fallback error:", err.message);
    }
  }

  await sock.relayMessage(
    from,
    {
      buttonsMessage: {
        buttons: [
          {
            buttonId: ".owner",
            buttonText: { displayText: "☺️ ᗪEᐯ" },
            type: 1,
          },
          {
            buttonId: ".list",
            buttonText: { displayText: "📜 ᒪιѕт" },
            type: 1,
          },
          {
            buttonId: ".tgpair",
            buttonText: { displayText: "🌚 Tꫀʟɪɢʀᴀᴍ 𝐏ᴀɪʀ" },
            type: 1,
          },
        ],
        contentText: menuText,
        footerText: "𝘔ᴀᴅᴇ 𝘞ɪᴛʜ 𝘉ʏᴇ 𝘍ᴀʜɪᴍ 𝘉ʙᴢ",
        contextInfo: {
          mentionedJid: [],
          groupMentions: [],
          statusAttributions: [],
        },
        headerType: 6,
        locationMessage: {
          degreesLatitude: 0,
          degreesLongitude: 0,
          name: `${botName} • Online`,
          address: "Type .menu & menu2 <package> for more",
          jpegThumbnail: thumb,
        },
        viewOnce: true,
      },
    },
    {
      additionalNodes: [
        {
          tag: "biz",
          attrs: {},
          content: [
            {
              tag: "interactive",
              attrs: { type: "native_flow", v: "1" },
              content: [
                { tag: "native_flow", attrs: { v: "9", name: "mixed" } },
              ],
            },
          ],
        },
      ],
    },
  );
}

// Telegram pair button/command handler
Module({
  command: "tgpair",
  aliases: ["telepair", "telegrampair"],
  package: "general",
  description: "Get Telegram pair bot link",
})(async (message) => {
  await message.conn.sendMessage(message.from, {
    text: `🤖 *ᴛᴇʟɪɢʀᴀᴍ ᴘᴀɪʀ ʟɪɴᴋ* 𓋜\n\n🔗 ${TELEGRAM_PAIR_URL}`,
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
*╭─── ✧ ${name} ✧ ───╮*
*│ 💗 ᴜᴘᴛɪᴍᴇ    :* ${runtime(process.uptime())}
*│ 🫦 ᴍᴏᴅᴇ      :* ${isPublic ? "PUBLIC ❤️‍🩹" : "PRIVATE 🫣"}
*│ 👀 ᴘʀᴇꜰɪx    :* ${config.prefix}
*│ 🧰 ᴛᴏᴛᴀʟ ᴄᴍᴅ :* ${totalCmds}
*│ 🔖 ʀᴀᴍ       :* ${ram}
*│ 🥹 ᴛɪᴍᴇ      :* ${time}
*│ 🌻 ᴜsᴇʀ      :* ${userName}
*│ 🕊️ ᴘᴀɪʀ      :* ${TELEGRAM_PAIR_URL}
*╰─────────── 𓋜 ───────────╯*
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

    // ✅ Send the location+buttons menu instead of the plain video caption
    await sendMenuLocationButtons(
      message.conn,
      message.from,
      BOT_PIC_URL,
      name,
      _cmd_st,
    );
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
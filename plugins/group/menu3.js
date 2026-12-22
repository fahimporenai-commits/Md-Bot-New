import os from "os";
import crypto from "crypto";
import { Module, getCommands } from "../../lib/plugins.js";
import { db } from "../../lib/client.js";
import config from "../../config.js";

const BOT_NAME = "Fahim bbz";
const BOT_VERSION = "1.2.0";
const OWNER_NAME = "Fahim bbz";
const CHANNEL_LINK =
  process.env.WA_CHANNEL_LINK ||
  "https://whatsapp.com/channel/0029VbDLv0h1dAw6SRSiPr30";

const CATEGORY_EMOJIS = {
  owner: "👑",
  main: "🏠",
  general: "📜",
  utility: "🧰",
  tools: "🔧",
  fun: "🎉",
  game: "🎮",
  download: "📥",
  search: "🔎",
  sticker: "🫧",
  media: "🎬",
  ai: "🤖",
  group: "👥",
  info: "📊",
  premium: "💎",
};

const STARTED_AT = Date.now();

function formatUptime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return [d ? `${d}d` : "", h ? `${h}h` : "", m ? `${m}m` : "", `${r}s`]
    .filter(Boolean)
    .join(" ");
}

function getTimeGreeting() {
  const hour = Number(
    new Date().toLocaleString("en-US", {
      timeZone: "Asia/Dhaka",
      hour: "2-digit",
      hour12: false,
    })
  );
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  if (hour < 20) return "Good Evening";
  return "Good Night";
}

function escapeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003C")
    .replace(/>/g, "\\u003E")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function buildCategoriesData() {
  const cmds = getCommands().filter(
    (c) => c && c.command && c.command !== "undefined" && !c.dontaddmenu
  );
  const map = new Map();
  for (const c of cmds) {
    const pkg = String(c.package || "general").toLowerCase();
    if (!map.has(pkg)) map.set(pkg, []);
    map.get(pkg).push(c.command);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, list]) => ({
      name,
      emoji: CATEGORY_EMOJIS[name] || "📁",
      cmds: [...new Set(list)].sort(),
    }));
}

const MENU_HTML_TEMPLATE = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;padding:0;background:transparent!important;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
button,input{font-family:inherit}button{cursor:pointer}
.hidden{display:none!important}
.wrap{width:100%;max-width:440px;margin:0 auto;padding:6px}
.app{--a1:#ff4fb8;--a2:#8b5cf6;--a3:#38bdf8;--gold:#ffd166;--glass:rgba(255,255,255,.07);--line:rgba(255,255,255,.14);position:relative;overflow:hidden;display:flex;flex-direction:column;height:min(168vw,720px);min-height:520px;border-radius:30px;background:linear-gradient(165deg,#170b38,#0a0620 62%,#0d0828);border:1px solid var(--line)}
.topbar{display:flex;align-items:center;gap:9px;padding:12px 14px 8px}
.logo{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;font-size:18px;background:linear-gradient(135deg,var(--a1),var(--a2))}
.tb-name{flex:1;min-width:0}.tb-name b{display:block;font-size:13.5px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-name small{display:flex;align-items:center;gap:5px;font-size:9.5px;font-weight:800;color:#7dffb2}
.dot{width:7px;height:7px;border-radius:50%;background:#3dff8b}
.views{position:relative;flex:1;min-height:0}
.view{position:absolute;inset:0;overflow-y:auto;padding:4px 14px 18px;display:none}
.view.on{display:block}
.hero{text-align:center;padding:8px 0 4px}
.uname{margin-top:4px;font-size:22px;font-weight:900;background:linear-gradient(90deg,#fff,var(--gold) 50%,var(--a1));-webkit-background-clip:text;background-clip:text;color:transparent}
.pills{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:10px}
.pill{padding:5px 10px;border-radius:999px;font-size:10px;font-weight:800;background:var(--glass);border:1px solid var(--line)}
.pill.hot{background:linear-gradient(135deg,var(--a1),var(--a2));border:0}
.h-title{margin:14px 2px 8px;font-size:10.5px;font-weight:900;letter-spacing:1.6px;color:var(--gold)}
.panel{padding:6px 13px;border-radius:18px;background:var(--glass);border:1px solid var(--line)}
.row{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px dashed rgba(255,255,255,.12);font-size:11.5px}
.row:last-child{border-bottom:0}
.cgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.cc{padding:12px;border-radius:16px;border:1px solid var(--line);background:var(--glass);color:#fff;text-align:left}
.cc b{display:block;font-size:12px;margin-top:6px}.cc small{color:rgba(255,255,255,.65);font-size:10px}
.chips{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}
.chip{padding:8px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.08);color:#fff;font-size:12px;font-weight:700}
.search input{width:100%;height:40px;border-radius:20px;border:1px solid var(--line);background:rgba(0,0,0,.35);color:#fff;padding:0 14px;outline:none}
.tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:0 10px 10px;padding:6px;border-radius:22px;background:rgba(10,6,32,.9);border:1px solid var(--line)}
.tab{padding:8px 0;border:0;border-radius:16px;background:transparent;color:rgba(255,255,255,.65);font-size:10px;font-weight:900}
.tab.on{color:#fff;background:linear-gradient(135deg,rgba(255,79,184,.38),rgba(139,92,246,.38))}
.toast{position:absolute;left:14px;right:14px;bottom:76px;padding:10px;border-radius:14px;background:rgba(18,10,48,.96);border:1px solid rgba(255,255,255,.25);text-align:center;font-size:12px;opacity:0;transition:.2s;pointer-events:none}
.toast.show{opacity:1}
</style>
</head>
<body>
<div class="wrap"><div class="app">
  <div class="topbar">
    <div class="logo">🌸</div>
    <div class="tb-name"><b id="botName">Fahim bbz</b><small><i class="dot"></i>ONLINE</small></div>
  </div>
  <div class="views">
    <section class="view on" id="v-home">
      <div class="hero">
        <div id="greet" style="font-size:11px;color:rgba(255,255,255,.7)"></div>
        <div class="uname" id="uname">User</div>
        <div class="pills">
          <span class="pill hot" id="pillMode">PUBLIC</span>
          <span class="pill" id="pillPrefix">.</span>
          <span class="pill" id="pillUp">0s</span>
          <span class="pill" id="pillTotal">0 CMD</span>
        </div>
      </div>
      <div class="h-title">🤖 BOT & USER INFO</div>
      <div class="panel" id="infoBox"></div>
    </section>
    <section class="view" id="v-menu">
      <div class="search" style="margin-bottom:8px"><input id="q" placeholder="Search command..."></div>
      <div class="cgrid" id="cats"></div>
      <div class="chips" id="cmds"></div>
    </section>
    <section class="view" id="v-info">
      <div class="h-title">📌 QUICK ACTIONS</div>
      <div class="panel" id="quickBox"></div>
    </section>
  </div>
  <nav class="tabs">
    <button class="tab on" data-v="home">🏠 HOME</button>
    <button class="tab" data-v="menu">🎀 MENU</button>
    <button class="tab" data-v="info">⚡ QUICK</button>
  </nav>
  <div class="toast" id="toast"></div>
</div></div>
<script>
(function(){
  const D = __MENU_DATA__;
  const $ = (id) => document.getElementById(id);
  $('botName').textContent = D.botName;
  $('greet').textContent = D.greeting;
  $('uname').textContent = D.userName;
  $('pillMode').textContent = D.mode;
  $('pillPrefix').textContent = 'PREFIX: ' + D.prefix;
  $('pillUp').textContent = D.uptime;
  $('pillTotal').textContent = D.totalCmds + ' CMD';

  const rows = [
    ['Bot', D.botName + ' v' + D.version],
    ['Owner', D.ownerName],
    ['Prefix', D.prefix],
    ['Uptime', D.uptime],
    ['Time', D.timeStr],
    ['Date', D.dateStr],
    ['User', D.userName],
    ['Role', D.role]
  ];
  $('infoBox').innerHTML = rows.map(([k,v]) => '<div class="row"><span>'+k+'</span><b>'+v+'</b></div>').join('');

  $('quickBox').innerHTML =
    '<div class="row"><span>Channel</span><b>' + D.channelLink + '</b></div>' +
    '<div class="row"><span>All Menu</span><b>' + D.prefix + 'menu</b></div>' +
    '<div class="row"><span>Runtime</span><b>' + D.prefix + 'runtime</b></div>';

  function toast(msg){
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 2000);
  }
  function copyCmd(cmd){
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(cmd).catch(()=>{});
    }
    toast('Copied: ' + cmd);
  }

  const catsEl = $('cats'), cmdsEl = $('cmds');
  function renderCats(list){
    catsEl.innerHTML = '';
    list.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'cc';
      b.innerHTML = '<span>' + c.emoji + '</span><b>' + c.name.toUpperCase() + '</b><small>' + c.cmds.length + ' cmds</small>';
      b.onclick = () => {
        cmdsEl.innerHTML = c.cmds.map((cmd) => '<button class="chip" data-c="'+D.prefix+cmd+'">'+D.prefix+cmd+'</button>').join('');
        cmdsEl.querySelectorAll('.chip').forEach((ch) => ch.onclick = () => copyCmd(ch.dataset.c));
      };
      catsEl.appendChild(b);
    });
  }
  renderCats(D.categories);

  $('q').oninput = (e) => {
    const term = e.target.value.trim().toLowerCase();
    if (!term) { cmdsEl.innerHTML = ''; renderCats(D.categories); return; }
    const hits = [];
    D.categories.forEach((c) => c.cmds.forEach((cmd) => { if (cmd.toLowerCase().includes(term)) hits.push(cmd); }));
    cmdsEl.innerHTML = hits.slice(0, 40).map((cmd) => '<button class="chip" data-c="'+D.prefix+cmd+'">'+D.prefix+cmd+'</button>').join('');
    cmdsEl.querySelectorAll('.chip').forEach((ch) => ch.onclick = () => copyCmd(ch.dataset.c));
  };

  document.querySelectorAll('.tab').forEach((t) => {
    t.onclick = () => {
      document.querySelectorAll('.tab').forEach((x) => x.classList.remove('on'));
      document.querySelectorAll('.view').forEach((x) => x.classList.remove('on'));
      t.classList.add('on');
      $('v-' + t.dataset.v).classList.add('on');
    };
  });
})();
</script>
</body>
</html>`;

async function sendRichHtml(sock, chatId, html, title = `${BOT_NAME} MENU`) {
  if (!sock || typeof sock.relayMessage !== "function") {
    throw new Error("Socket does not support relayMessage()");
  }
  const responseId = crypto.randomUUID();
  await sock.relayMessage(
    chatId,
    {
      messageContextInfo: {
        deviceListMetadata: {},
        deviceListMetadataVersion: 2,
        botMetadata: { messageDisclaimerText: "", botResponseId: responseId },
      },
      botForwardedMessage: {
        message: {
          richResponseMessage: {
            messageType: 1,
            submessages: [{ messageType: 2, messageText: title }],
            unifiedResponse: {
              data: Buffer.from(
                JSON.stringify({
                  response_id: responseId,
                  sections: [
                    {
                      view_model: {
                        primitive: {
                          __typename: "GenAIaeacdsnwHtmlPrimitive",
                          payload: html,
                          trusted_sources: [],
                        },
                        __typename: "GenAISingleLayoutViewModel",
                      },
                    },
                  ],
                })
              ).toString("base64"),
            },
            contextInfo: {
              forwardingScore: 1,
              isForwarded: true,
              forwardedAiBotMessageInfo: { botJid: "0@bot" },
              forwardOrigin: 4,
            },
          },
        },
      },
    },
    { messageId: responseId }
  );
}

function buildFallbackMenuText(data) {
  const catLines = data.categories
    .map((c) => `• ${c.emoji} *${c.name.toUpperCase()}* (${c.cmds.length})`)
    .join("\n");
  return [
    `Hai *${data.userName}* 🪸`,
    `Ami *${data.botName}*, apnar WhatsApp assistant.`,
    ``,
    `╭─〔 🤖 *BOT INFO* 〕`,
    `│ 🖐 Name    : *${data.botName}*`,
    `│ 🔑 Version : *v${data.version}*`,
    `│ ⚙️ Mode    : *${data.mode}*`,
    `│ 🧶 Prefix  : *[ ${data.prefix} ]*`,
    `│ ⏱ Uptime  : *${data.uptime}*`,
    `│ 👑 Owner   : *${data.ownerName}*`,
    `╰────────────────⬣`,
    ``,
    `📂 *CATEGORIES*`,
    catLines,
    ``,
    `Powered by Fahim Bot`,
  ].join("\n");
}

Module({
  command: "menu3",
  alias: ["menuv22", "richmenu"],
  package: "general",
  description: "Rich HTML interactive menu for Fahim bbz",
})(async (message) => {
  const sock = message?.conn || message?.client || message?.sock;
  const chatId = message?.from || message?.key?.remoteJid;
  if (!sock || !chatId) return;

  const prefix = config.prefix || ".";
  const isPublic = db.get(message.botnum, "mode", true) === true;
  const now = new Date();
  const timeStr = now.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const dateStr = now.toLocaleDateString("en-GB", {
    timeZone: "Asia/Dhaka",
  });

  const categories = buildCategoriesData();
  const totalCmds = categories.reduce((sum, c) => sum + c.cmds.length, 0);

  const data = {
    botName: BOT_NAME,
    version: BOT_VERSION,
    ownerName: OWNER_NAME,
    channelLink: CHANNEL_LINK,
    greeting: getTimeGreeting(),
    userName: message.pushName || "User",
    role: message.isOwner ? "Owner" : message.isAdmin ? "Admin" : "User",
    mode: isPublic ? "PUBLIC" : "PRIVATE",
    prefix,
    uptime: formatUptime((Date.now() - STARTED_AT) / 1000),
    timeStr,
    dateStr,
    totalCmds,
    categories,
  };

  const html = MENU_HTML_TEMPLATE.replace(
    "__MENU_DATA__",
    escapeJsonForScript(data)
  );

  try {
    await sendRichHtml(sock, chatId, html, `${BOT_NAME} — RICH MENU`);
  } catch {
    await sock.sendMessage(chatId, { text: buildFallbackMenuText(data) });
  }
});

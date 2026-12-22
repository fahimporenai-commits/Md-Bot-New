import os from "os";
import crypto from "crypto";
import { Module } from "../../lib/plugins.js";

const startedAt = Date.now();

const fmtDuration = (ms) => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [
    d ? `${d}d` : "",
    h ? `${h}h` : "",
    m ? `${m}m` : "",
    `${s}s`,
  ]
    .filter(Boolean)
    .join(" ");
};

const bytes = (n) => {
  if (!Number.isFinite(n) || n <= 0) return "0 MB";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i >= 2 ? 2 : 1)} ${units[i]}`;
};

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c])
  );

function collectStats(sock) {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  const ramPct = Math.min(
    100,
    Math.round((usedMem / Math.max(1, totalMem)) * 100)
  );
  const cpus = os.cpus() || [];
  const load = os.loadavg?.()[0] || 0;
  const cpuPct = cpus.length
    ? Math.min(100, Math.round((load / cpus.length) * 100))
    : 0;
  const node = process.version;
  const platform = `${os.type()} ${os.release()}`;
  const host = os.hostname();
  const botUptime = fmtDuration(Date.now() - startedAt);
  const serverUptime = fmtDuration(os.uptime() * 1000);
  const now = new Date().toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "medium",
  });
  const sockState = sock?.user ? "CONNECTED" : "ONLINE / READY";
  return {
    totalMem,
    freeMem,
    usedMem,
    ramPct,
    cpuPct,
    node,
    platform,
    host,
    botUptime,
    serverUptime,
    now,
    sockState,
  };
}

function buildHtml(sock) {
  const s = collectStats(sock);
  const ramBar = Math.max(3, s.ramPct);
  const cpuBar = Math.max(3, s.cpuPct);

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
  *{box-sizing:border-box}html,body{margin:0;padding:0;background:#020817;color:#eaf7ff;font-family:Arial,Helvetica,sans-serif}body{overflow:hidden}.frame{width:100%;min-height:600px;position:relative;overflow:hidden;background:radial-gradient(ellipse at 50% 48%,#0a3d78 0,#06234b 36%,#03132d 70%,#010713 100%);border:1px solid #1d83b9;box-shadow:inset 0 0 28px #00bfff44}.frame:before{content:"";position:absolute;inset:0;background-image:radial-gradient(1px 1px at 8% 18%,#fff 99%,transparent),radial-gradient(2px 2px at 19% 72%,#9feaff 99%,transparent),radial-gradient(1px 1px at 38% 12%,#fff 99%,transparent),radial-gradient(1px 1px at 61% 23%,#fff 99%,transparent),radial-gradient(2px 2px at 82% 61%,#b8efff 99%,transparent),radial-gradient(1px 1px at 92% 16%,#fff 99%,transparent),radial-gradient(1px 1px at 74% 88%,#fff 99%,transparent);background-size:100% 100%;opacity:.8;animation:starDrift 22s linear infinite}.nebula{position:absolute;width:75%;height:48%;left:12%;top:28%;background:radial-gradient(ellipse,#0875b966 0,transparent 68%);filter:blur(24px);animation:nebula 8s ease-in-out infinite alternate}.top{height:55px;position:relative;z-index:2;padding:12px 15px;border-bottom:1px solid #39bff477;background:linear-gradient(90deg,#06182dcc,#0a3764aa,#06182dcc);display:flex;align-items:center;justify-content:space-between}.brand{font-size:14px;font-weight:900;letter-spacing:2px;color:#eafaff;text-shadow:0 0 12px #00cfff}.brand small{display:block;font-size:8px;letter-spacing:3px;color:#67dfff;margin-top:3px}.live{font-size:9px;letter-spacing:1px;color:#a9ffd7;border:1px solid #35e6a5;border-radius:20px;padding:6px 9px;background:#063b3777}.dot{display:inline-block;width:6px;height:6px;background:#4cffb0;border-radius:50%;margin-right:5px;box-shadow:0 0 9px #4cffb0;animation:pulse 1.4s infinite}.layout{position:relative;z-index:1;display:grid;grid-template-columns:130px minmax(0,1fr) 145px;gap:9px;padding:12px 10px 10px;min-height:490px}.side{display:flex;flex-direction:column;gap:9px}.panel{border:1px solid #267bb0;background:linear-gradient(145deg,#08264bdc,#04152be8);box-shadow:inset 0 0 14px #00aaff18,0 0 10px #00172d;border-radius:5px;padding:9px;position:relative;overflow:hidden}.panel:after{content:"";position:absolute;top:0;left:8%;width:45%;height:1px;background:#8ceaff;box-shadow:0 0 8px #42dfff}.label{font-size:8px;color:#75dfff;letter-spacing:1.5px;text-transform:uppercase;margin-bottom:8px}.value{font-size:17px;font-weight:800;color:#f0fbff;text-shadow:0 0 10px #00cfff66}.sub{font-size:8px;color:#8caecb;margin-top:4px;line-height:1.5}.metric{margin:9px 0}.metric-head{display:flex;justify-content:space-between;font-size:9px;color:#c9eaff;margin-bottom:5px}.bar{height:5px;background:#102f4d;border-radius:8px;overflow:hidden}.fill{height:100%;border-radius:8px;background:linear-gradient(90deg,#087bff,#00eaff);box-shadow:0 0 9px #00cfff;animation:barGlow 2s ease-in-out infinite alternate}.center{min-width:0;position:relative;display:flex;flex-direction:column;justify-content:center;align-items:center}.ship-caption{text-align:center;font-size:9px;letter-spacing:3px;color:#8eeaff;margin:2px 0 0;text-shadow:0 0 9px #00dfff}.ship-wrap{width:100%;max-width:560px;position:relative;filter:drop-shadow(0 10px 18px #000b)}.ship-wrap:before{content:"";position:absolute;inset:24% 8%;background:radial-gradient(ellipse,#23bfff44,transparent 68%);filter:blur(16px)}svg{width:100%;height:auto;position:relative;overflow:visible}.ship{transform-origin:50% 50%;animation:float 6s ease-in-out infinite}.ring{transform-origin:50% 50%;animation:rotate 18s linear infinite}.engine{animation:engine 1.1s ease-in-out infinite alternate}.light{animation:blink 1.8s steps(2) infinite}.beam{animation:beam 3s ease-in-out infinite alternate}.radar{width:74px;height:74px;border-radius:50%;border:1px solid #2d9cc9;background:repeating-radial-gradient(circle,transparent 0 12px,#1a78a455 13px 14px);position:relative;overflow:hidden;margin:5px auto}.radar:before{content:"";position:absolute;width:50%;height:50%;left:50%;top:50%;transform-origin:0 0;background:conic-gradient(from 0deg,#00e5ff99,transparent 75deg);animation:rotate 3s linear infinite}.radar:after{content:"";position:absolute;width:5px;height:5px;border-radius:50%;background:#9effff;left:50%;top:50%;box-shadow:0 0 9px #00eaff}.log{font-size:8px;line-height:1.7;color:#9bbbd4;border-bottom:1px solid #17456a;padding:5px 0}.log b{color:#62e5ff;font-weight:600}.foot{position:relative;z-index:2;border-top:1px solid #2a83b4;background:#031329;padding:9px 12px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:8px;color:#80a9c9}.foot strong{color:#d9f7ff}.chip{border:1px solid #236c9a;padding:4px 7px;border-radius:3px;color:#9ceaff}.scan{pointer-events:none;position:absolute;inset:0;z-index:3;background:repeating-linear-gradient(0deg,transparent 0 4px,#65dfff08 5px);mix-blend-mode:screen}.corner{position:absolute;width:12px;height:12px;border-color:#76eaff;border-style:solid;z-index:4}.tl{top:4px;left:4px;border-width:2px 0 0 2px}.tr{top:4px;right:4px;border-width:2px 2px 0 0}.bl{bottom:4px;left:4px;border-width:0 0 2px 2px}.br{bottom:4px;right:4px;border-width:0 2px 2px 0}
  @keyframes float{0%,100%{transform:translateY(0) rotate(-.4deg)}50%{transform:translateY(-8px) rotate(.4deg)}}@keyframes rotate{to{transform:rotate(360deg)}}@keyframes pulse{50%{opacity:.3;box-shadow:0 0 2px #4cffb0}}@keyframes blink{50%{opacity:.15}}@keyframes engine{to{opacity:.45;filter:blur(2px)}}@keyframes nebula{to{transform:translate(18px,-10px) scale(1.15);opacity:.5}}@keyframes starDrift{to{background-position:35px -25px}}@keyframes barGlow{to{filter:brightness(1.5)}}@keyframes beam{to{opacity:.25;transform:scaleX(.7)}}
  @media(max-width:560px){.frame{min-height:540px}.layout{grid-template-columns:1fr 1fr;min-height:430px}.center{grid-column:1/3;grid-row:1}.side.left{grid-column:1;grid-row:2}.side.right{grid-column:2;grid-row:2}.ship-wrap{max-width:420px}.side .panel{padding:7px}.value{font-size:14px}.top{height:49px}.label{font-size:7px}}
  @media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important}}
  </style></head><body><div class="frame"><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i><div class="nebula"></div><div class="scan"></div>
  <header class="top"><div class="brand">Fahim bbz <small>GALACTIC SPACE STATION · CONTROL DECK</small></div><div class="live"><i class="dot"></i>SYSTEM ${esc(s.sockState)}</div></header>
  <main class="layout"><section class="side left">
    <div class="panel"><div class="label">Core telemetry</div><div class="metric"><div class="metric-head"><span>CPU LOAD</span><b>${s.cpuPct}%</b></div><div class="bar"><div class="fill" style="width:${cpuBar}%"></div></div></div><div class="metric"><div class="metric-head"><span>MEMORY</span><b>${s.ramPct}%</b></div><div class="bar"><div class="fill" style="width:${ramBar}%"></div></div></div><div class="sub">${esc(bytes(s.usedMem))} / ${esc(bytes(s.totalMem))}</div></div>
    <div class="panel"><div class="label">Navigation radar</div><div class="radar"></div><div class="sub" style="text-align:center">DEEP SPACE SCAN · ACTIVE</div></div>
    <div class="panel"><div class="label">Mission clock</div><div class="value">${esc(s.botUptime)}</div><div class="sub">BOT OPERATION TIME</div><div class="sub" style="margin-top:8px">SERVER: <b style="color:#d8f7ff">${esc(s.serverUptime)}</b></div></div>
  </section>
  <section class="center"><div class="ship-caption">ORBITAL COMMAND VESSEL · FB-01</div><div class="ship-wrap"><svg viewBox="0 0 760 390" role="img" aria-label="Highly detailed futuristic orbital space station spaceship">
    <defs>
      <linearGradient id="hull" x1="0" y1="0" x2="0.2" y2="1"><stop stop-color="#f4fbff"/><stop offset=".18" stop-color="#8ea9c1"/><stop offset=".42" stop-color="#263f5a"/><stop offset=".7" stop-color="#b8cbd9"/><stop offset="1" stop-color="#25384d"/></linearGradient>
      <linearGradient id="dark" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#52718b"/><stop offset=".45" stop-color="#122b45"/><stop offset="1" stop-color="#071526"/></linearGradient>
      <linearGradient id="solar" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6bdcff" stop-opacity=".85"/><stop offset=".5" stop-color="#12518a" stop-opacity=".8"/><stop offset="1" stop-color="#061c3a"/></linearGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0ae"/><stop offset=".5" stop-color="#bd8b38"/><stop offset="1" stop-color="#49321a"/></linearGradient>
      <radialGradient id="glow"><stop stop-color="#b7f8ff"/><stop offset=".3" stop-color="#16baff"/><stop offset="1" stop-color="#0075ce" stop-opacity="0"/></radialGradient>
      <filter id="shadow"><feGaussianBlur stdDeviation="5"/></filter>
      <filter id="shine"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <ellipse cx="380" cy="213" rx="330" ry="62" fill="#00aaff" opacity=".12" filter="url(#shadow)"/>
    <g class="ring" fill="none" stroke="#a8c7d8" opacity=".9"><ellipse cx="500" cy="190" rx="91" ry="139" stroke-width="5"/><ellipse cx="500" cy="190" rx="82" ry="130" stroke="#e3f7ff" stroke-width="1.5"/><path d="M410 190h180M500 51v278M435 91l130 198M565 91L435 289" stroke="#6e91a9" stroke-width="2"/><path d="M500 54l-8 13 16 0zM500 326l-8-13h16z" fill="#d8edf7" stroke="none"/></g>
    <g class="ship">
      <ellipse cx="365" cy="213" rx="270" ry="16" fill="#000" opacity=".35" filter="url(#shadow)"/>
      <g><path d="M90 180h75v58H90z" fill="url(#dark)" stroke="#9cb6c8" stroke-width="3"/><path d="M94 190h-28v38h28" fill="#122d47" stroke="#6b91a9" stroke-width="3"/><ellipse class="engine" cx="65" cy="209" rx="18" ry="23" fill="url(#glow)"/><path d="M45 199l-26 10 26 10" fill="#29cfff" opacity=".55"/><path d="M105 184v50m15-50v50m15-50v50" stroke="#c4d9e5" stroke-width="3"/></g>
      <path d="M143 190L578 184l37 18-37 18-435-6z" fill="url(#hull)" stroke="#d5e8f2" stroke-width="2"/><path d="M151 193l426-4" stroke="#fff" stroke-width="2" opacity=".7"/><path d="M157 216l416 2" stroke="#071b30" stroke-width="5"/><path d="M178 190v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25m15-25v25" stroke="#253e55" stroke-width="4"/>
      <path d="M572 178l52-15 33 11 12 23-17 21-36 9-47-12z" fill="url(#hull)" stroke="#e1f5ff" stroke-width="2"/><path d="M602 174l25-7 20 9-2 15-33 6-15-8z" fill="#123e60" stroke="#6bcfff" stroke-width="2"/><path d="M630 212l29 3 14-17" fill="none" stroke="#f3d28b" stroke-width="3"/>
      <path d="M500 92l-8 67m15 93l-5 65M455 112l28 58m32 40l-20 58M548 104l-30 63m-27 47l28 68" stroke="url(#gold)" stroke-width="7"/><path d="M500 92l-8 67m15 93l-5 65" stroke="#f5e4b5" stroke-width="1.5"/>
      <g transform="rotate(-13 300 130)"><path d="M280 181V83h13v98" fill="url(#dark)" stroke="#9fc5d8" stroke-width="2"/><rect x="220" y="74" width="134" height="78" fill="url(#solar)" stroke="#b9eaff" stroke-width="2"/><path d="M242 74v78m22-78v78m22-78v78m22-78v78m22-78v78M220 93h134m-134 20h134m-134 20h134" stroke="#64c9f2" stroke-width="1.5" opacity=".8"/></g>
      <g transform="rotate(12 395 280)"><path d="M391 218v70" stroke="#d1e7f2" stroke-width="6"/><rect x="350" y="275" width="83" height="45" fill="url(#solar)" stroke="#b9eaff" stroke-width="2"/><path d="M370 275v45m21-45v45m21-45v45m-62-30h83m-83 15h83" stroke="#64c9f2" stroke-width="1.4"/></g>
      <path d="M255 183l-22-82m-8 7l17-5m-20 16l20-5m-16 17l19-5m-15 17l18-5" stroke="#d9eaf3" stroke-width="3" fill="none"/><path d="M232 101l-14-13m14 13l15-15" stroke="#a9c7d7" stroke-width="2"/><path d="M405 185l23-57m-9 4l18 7m-21 3l18 7m-22 2l18 7" stroke="#dcecf5" stroke-width="3" fill="none"/><path d="M420 128q22-20 34 4q-18 8-34-4z" fill="#91b9cf" stroke="#e0f4ff" stroke-width="2"/>
      <path d="M310 220l-15 30h42l-10-30m130-2l-7 28h34l-8-27" fill="url(#dark)" stroke="#a8c6d7" stroke-width="2"/><path d="M295 250h42m116-4h34" stroke="#e0f5ff" stroke-width="3"/>
      <circle class="light" cx="582" cy="185" r="4" fill="#ffdf82" filter="url(#shine)"/><circle class="light" cx="160" cy="208" r="3" fill="#00eaff"/><circle class="light" cx="500" cy="54" r="3" fill="#ffcf69"/><circle class="light" cx="500" cy="326" r="3" fill="#ffcf69"/><path class="beam" d="M620 191h70" stroke="#37dfff" stroke-width="3" opacity=".7" filter="url(#shine)"/>
    </g>
    <g opacity=".65" fill="#8eeaff"><circle cx="120" cy="80" r="2"/><circle cx="660" cy="95" r="2"/><circle cx="690" cy="280" r="1.5"/><circle cx="80" cy="300" r="1.5"/><circle cx="360" cy="55" r="1"/></g>
  </svg></div><div class="ship-caption">FLIGHT SYSTEMS NOMINAL · ORBITAL STATION ONLINE</div></section>
  <section class="side right">
    <div class="panel"><div class="label">Power systems</div><div class="metric"><div class="metric-head"><span>CPU</span><b>${s.cpuPct}%</b></div><div class="bar"><div class="fill" style="width:${cpuBar}%"></div></div></div><div class="metric"><div class="metric-head"><span>RAM</span><b>${s.ramPct}%</b></div><div class="bar"><div class="fill" style="width:${ramBar}%"></div></div></div><div class="sub">${esc(bytes(s.freeMem))} MEMORY AVAILABLE</div></div>
    <div class="panel"><div class="label">System diagnostics</div><div class="log"><b>●</b> WhatsApp link <span style="float:right;color:#75ffc1">READY</span></div><div class="log"><b>●</b> Node runtime <span style="float:right;color:#75ffc1">${esc(s.node)}</span></div><div class="log"><b>●</b> Host OS <span style="float:right">${esc(os.platform())}</span></div><div class="log"><b>●</b> Process ID <span style="float:right">${process.pid}</span></div></div>
    <div class="panel"><div class="label">Vessel telemetry</div><div class="value" style="font-size:13px">NOMINAL</div><div class="sub">ALL SYSTEMS OPERATIONAL</div><div class="sub" style="margin-top:8px">HOST: ${esc(s.host).slice(0,22)}</div></div>
  </section></main>
  <footer class="foot"><span><strong>Fahim bbz</strong> · GALACTIC FLEET</span><span class="chip">${esc(s.platform).slice(0,34)}</span><span>${esc(s.now)} BST</span></footer></div></body></html>`;
}

async function sendRichHtml(sock, chatId, html) {
  const id = crypto.randomBytes(10).toString("hex").toUpperCase();
  const payload = {
    response_id: id,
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
  };

  return sock.relayMessage(
    chatId,
    {
      messageContextInfo: {
        deviceListMetadata: {},
        deviceListMetadataVersion: 2,
        botMetadata: { messageDisclaimerText: "", botResponseId: id },
      },
      botForwardedMessage: {
        message: {
          richResponseMessage: {
            messageType: 1,
            submessages: [
              { messageType: 2, messageText: "Fahim bbz — GALACTIC SPACE STATION" },
            ],
            unifiedResponse: {
              data: Buffer.from(JSON.stringify(payload)).toString("base64"),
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
    { messageId: id }
  );
}

function formatFallbackText(s) {
  return [
    `🛸 *Fahim bbz — RUNTIME*`,
    `• Status: ${s.sockState}`,
    `• Bot Uptime: ${s.botUptime}`,
    `• Server Uptime: ${s.serverUptime}`,
    `• CPU: ${s.cpuPct}% | RAM: ${s.ramPct}% (${bytes(s.usedMem)} / ${bytes(s.totalMem)})`,
    `• Node: ${s.node} | OS: ${s.platform}`,
    `• Time: ${s.now} BST`,
    `Powered by Fahim Bot`,
  ].join("\n");
}

Module({
  command: "runtime",
  alias: ["👾"],
  package: "general",
  description: "Galactic Space Station runtime dashboard",
})(async (message) => {
  const sock = message?.conn || message?.client || message?.sock;
  const chatId = message?.from || message?.key?.remoteJid;
  if (!sock || !chatId) return;

  try {
    if (typeof sock.relayMessage === "function") {
      const html = buildHtml(sock);
      await sendRichHtml(sock, chatId, html);
      return;
    }
    await sock.sendMessage(chatId, { text: formatFallbackText(collectStats(sock)) });
  } catch (err) {
    console.error("[Fahim bbz RUNTIME]", err);
    await sock.sendMessage(chatId, { text: formatFallbackText(collectStats(sock)) });
  }
});

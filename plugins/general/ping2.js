import os from "os";
import fs from "fs";
import { execFileSync } from "child_process";
import { randomUUID } from "crypto";
import { Module } from "../../lib/plugins.js";

const HISTORY_MAX = 24;
const SAMPLE_INTERVAL = 10000;
const cpuHistory = [];
const ramHistory = [];
let trackerStarted = false;
let trackerTimer = null;
let previousNet = null;

const clamp = (n, min = 0, max = 100) =>
  Math.min(max, Math.max(min, Number(n) || 0));
const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

function formatSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  const index = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1
  );
  return `${(value / Math.pow(1024, index)).toFixed(1)} ${units[index]}`;
}

function formatTime(seconds) {
  let value = Math.max(0, Math.floor(Number(seconds) || 0));
  const d = Math.floor(value / 86400);
  value %= 86400;
  const h = Math.floor(value / 3600);
  value %= 3600;
  const m = Math.floor(value / 60);
  const s = value % 60;
  if (d) return `${d}d ${h}h ${m}m`;
  if (h) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}

function getCpuSnapshot() {
  const cpus = os.cpus() || [];
  let total = 0;
  let idle = 0;
  for (const cpu of cpus) {
    for (const value of Object.values(cpu.times || {})) total += value;
    idle += cpu.times?.idle || 0;
  }
  return { total, idle };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getCpuPercent(sampleMs = 350) {
  try {
    const first = getCpuSnapshot();
    await sleep(sampleMs);
    const second = getCpuSnapshot();
    const total = second.total - first.total;
    const idle = second.idle - first.idle;
    if (total <= 0) {
      return clamp((os.loadavg()[0] / Math.max(1, os.cpus().length)) * 100);
    }
    return clamp(((total - idle) / total) * 100);
  } catch {
    return clamp((os.loadavg()[0] / Math.max(1, os.cpus().length)) * 100);
  }
}

function getMemoryStats() {
  const total = os.totalmem();
  const free = os.freemem();
  const used = Math.max(0, total - free);
  return {
    total,
    free,
    used,
    percent: total > 0 ? clamp((used / total) * 100) : 0,
  };
}

function getNetworkStats() {
  let activeInterface = "N/A";
  let totalRx = 0;
  let totalTx = 0;

  try {
    const interfaces = os.networkInterfaces();
    for (const [name, addresses] of Object.entries(interfaces)) {
      if (name === "lo" || name.toLowerCase().startsWith("lo")) continue;
      if (
        (addresses || []).some(
          (a) =>
            a &&
            (a.family === "IPv4" || a.family === 4) &&
            !a.internal
        )
      ) {
        activeInterface = name;
        break;
      }
    }

    if (process.platform === "linux") {
      const content = fs.readFileSync("/proc/net/dev", "utf8");
      for (const line of content.split("\n")) {
        if (!line.includes(":")) continue;
        const [rawName, rawValues] = line.split(":");
        const name = rawName.trim();
        if (name === "lo") continue;
        const values = rawValues.trim().split(/\s+/).map(Number);
        if (values.length < 9) continue;
        if (activeInterface === "N/A" || name === activeInterface) {
          totalRx += values[0] || 0;
          totalTx += values[8] || 0;
          if (activeInterface === "N/A") activeInterface = name;
        }
      }
    }
  } catch {}

  let rxRate = 0;
  let txRate = 0;
  const now = Date.now();
  if (previousNet) {
    const elapsed = Math.max(0.001, (now - previousNet.time) / 1000);
    rxRate = Math.max(0, totalRx - previousNet.rx) / elapsed;
    txRate = Math.max(0, totalTx - previousNet.tx) / elapsed;
  }
  previousNet = { rx: totalRx, tx: totalTx, time: now };
  return { activeInterface, totalRx, totalTx, rxRate, txRate };
}

function getDiskStats() {
  try {
    if (process.platform === "win32") {
      const output = execFileSync(
        "wmic",
        [
          "logicaldisk",
          "where",
          'DeviceID="C:"',
          "get",
          "Size,FreeSpace",
          "/format:value",
        ],
        { encoding: "utf8", timeout: 2500, stdio: ["ignore", "pipe", "ignore"] }
      );
      const free = Number(output.match(/FreeSpace=(\d+)/)?.[1] || 0);
      const total = Number(output.match(/Size=(\d+)/)?.[1] || 0);
      const used = Math.max(0, total - free);
      return {
        total,
        used,
        free,
        percent: total ? clamp((used / total) * 100) : 0,
      };
    }

    const output = execFileSync("df", ["-Pk", "/"], {
      encoding: "utf8",
      timeout: 2500,
      stdio: ["ignore", "pipe", "ignore"],
    });
    const row = output.trim().split("\n").slice(-1)[0].trim().split(/\s+/);
    const total = (Number(row[1]) || 0) * 1024;
    const used = (Number(row[2]) || 0) * 1024;
    const free = Math.max(0, total - used);
    return {
      total,
      used,
      free,
      percent: total ? clamp((used / total) * 100) : 0,
    };
  } catch {
    return { total: 0, used: 0, free: 0, percent: 0 };
  }
}

function pushHistory(cpu, ram) {
  cpuHistory.push(clamp(cpu));
  ramHistory.push(clamp(ram));
  while (cpuHistory.length > HISTORY_MAX) cpuHistory.shift();
  while (ramHistory.length > HISTORY_MAX) ramHistory.shift();
}

async function trackerSample() {
  const ram = getMemoryStats();
  const cpu = await getCpuPercent(180);
  pushHistory(cpu, ram.percent);
}

function startTracker() {
  if (trackerStarted) return;
  trackerStarted = true;
  const ram = getMemoryStats();
  for (let i = 0; i < HISTORY_MAX; i++) {
    cpuHistory.push(0);
    ramHistory.push(ram.percent);
  }
  trackerSample().catch(() => {});
  trackerTimer = setInterval(
    () =>
      trackerSample().catch((err) =>
        console.error("[pingui] tracker:", err)
      ),
    SAMPLE_INTERVAL
  );
  if (typeof trackerTimer.unref === "function") trackerTimer.unref();
}

function generateHTML(stats, cpuHist, ramHist) {
  const safeData = JSON.stringify({ stats, cpuHist, ramHist }).replace(
    /</g,
    "\\u003c"
  );
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#09051b">
<title>KOTA ITSUKI — CYBER CITY MONITOR</title>
<style>
:root{--bg:#09051b;--panel:#160d32;--line:#583b85;--white:#f7edff;--muted:#a995c9;--pink:#ff4fc8;--purple:#a66bff;--cyan:#43eaff;--lime:#c8ff65}
*{box-sizing:border-box;margin:0;padding:0}
body{padding:14px;color:var(--white);font-family:Inter,system-ui,sans-serif;background:#09051b}
.card{border:1px solid #9e65ff;border-radius:16px;padding:16px;background:linear-gradient(135deg,#24114a,#120929)}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}
.box{border:1px solid #583b85;border-radius:12px;padding:10px;background:#160d32}
small{color:#a995c9;display:block;font-size:10px}
b{font-size:14px;color:#43eaff}
</style>
</head>
<body>
<div class="card">
  <h2>KOTA ITSUKI · FAHIM BOT</h2>
  <div class="grid" id="grid"></div>
</div>
<script>
const { stats } = ${safeData};
const items = [
  ['Latency', stats.ping + ' ms'],
  ['CPU', stats.cpuLoadNum + '%'],
  ['RAM', stats.ramPercentNum + '% (' + stats.ramUsedStr + ')'],
  ['Disk', stats.diskPercentNum + '% (' + stats.diskUsedStr + ')'],
  ['Bot Uptime', stats.uptimeBot],
  ['Server Uptime', stats.serverUptime],
];
document.getElementById('grid').innerHTML = items.map(([k,v]) =>
  '<div class="box"><small>' + k + '</small><b>' + v + '</b></div>'
).join('');
</script>
</body>
</html>`;
}

async function sendRichMessage(sock, chatId, html) {
  if (!sock || typeof sock.relayMessage !== "function") {
    throw new Error("Socket does not support relayMessage()");
  }
  const responseId = randomUUID();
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
            submessages: [
              { messageType: 2, messageText: "KOTA ITSUKI — CYBER CITY MONITOR" },
            ],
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

function formatFallbackText(stats) {
  return [
    `🌃 *FAHIM BBZ BOT*`,
    `⚡ *Ping:* ${stats.ping} ms`,
    `🖥️ *CPU:* ${stats.cpuLoadNum}% (${stats.cpuCores} cores)`,
    `💾 *RAM:* ${stats.ramPercentNum}% (${stats.ramUsedStr} / ${stats.ramTotalStr})`,
    `💿 *Disk:* ${stats.diskPercentNum}% (${stats.diskUsedStr} / ${stats.diskTotalStr})`,
    `⏱️ *Bot Uptime:* ${stats.uptimeBot}`,
    `🖥️ *Server Uptime:* ${stats.serverUptime}`,
    `🌐 *Net:* ↓ ${stats.networkRxRateStr}/s | ↑ ${stats.networkTxRateStr}/s`,
    `🕒 *Time:* ${stats.timestamp}`,
    `Powered by Fahim Bot`,
  ].join("\n");
}

Module({
  command: "ping2",
  alias: ["cekspeed", "p-ui", "ceklatency", "sysm", "infstatus", "kota"],
  package: "general",
  description: "Animated cyberpunk city system monitor",
})(async (message) => {
  startTracker();
  const sock = message?.conn || message?.client || message?.sock;
  const chatId = message?.from || message?.key?.remoteJid;
  if (!sock || !chatId) return;

  try {
    if (typeof message.react === "function") await message.react("🌃");

    const ts = message?.key?.fromMe ? 0 : message?.messageTimestamp;
    const messageTime = ts ? Number(ts) * 1000 : Date.now();
    const latency = Math.max(1, Date.now() - messageTime);

    const [cpuPercent] = await Promise.all([getCpuPercent(450)]);
    const memory = getMemoryStats();
    const disk = getDiskStats();
    const network = getNetworkStats();
    const cpus = os.cpus() || [];
    const firstCpu = cpus[0] || {};
    const timestamp =
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(new Date()) + " BST";

    const stats = {
      ping: latency,
      platform: `${os.type()} ${os.release()}`,
      architecture: os.arch(),
      nodeVersion: process.version,
      uptimeBot: formatTime(process.uptime()),
      serverUptime: formatTime(os.uptime()),
      cpuModel: firstCpu.model || "Unknown CPU",
      cpuCores: cpus.length,
      cpuLoadNum: round1(cpuPercent),
      ramPercentNum: round1(memory.percent),
      ramTotalStr: formatSize(memory.total),
      ramUsedStr: formatSize(memory.used),
      ramFreeStr: formatSize(memory.free),
      diskPercentNum: round1(disk.percent),
      diskTotalStr: disk.total ? formatSize(disk.total) : "Unavailable",
      diskUsedStr: disk.total ? formatSize(disk.used) : "Unavailable",
      diskFreeStr: disk.total ? formatSize(disk.free) : "Unavailable",
      networkInterface: network.activeInterface,
      networkRxStr: formatSize(network.totalRx),
      networkTxStr: formatSize(network.totalTx),
      networkRxRateStr: formatSize(network.rxRate),
      networkTxRateStr: formatSize(network.txRate),
      timestamp,
    };

    pushHistory(stats.cpuLoadNum, stats.ramPercentNum);

    try {
      await sendRichMessage(
        sock,
        chatId,
        generateHTML(stats, [...cpuHistory], [...ramHistory])
      );
    } catch {
      await sock.sendMessage(chatId, { text: formatFallbackText(stats) });
    }

    if (typeof message.react === "function") await message.react("✅");
  } catch (error) {
    console.error("[pingui] error:", error);
    if (typeof message.react === "function") {
      try {
        await message.react("❌");
      } catch {}
    }
    await sock.sendMessage(chatId, {
      text: `❌ Ping failed: ${String(error?.message || error).slice(0, 200)}`,
    });
  }
});

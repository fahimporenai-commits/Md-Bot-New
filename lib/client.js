import pino from "pino";
import SessionManager from "./sessionManager.js";
import { createSocket } from "./createSocket.js";
import { ensurePlugins, forceLoadPlugins } from "./plugins.js";
import Serializer from "./serialize.js";
import config from "../config.js";
import { jidNormalizedUser } from "@whiskeysockets/baileys";
import WalDBFast from "./database/db-remote.js";
import path from "path";
import { fileURLToPath } from "url";
import { detectPlatformName } from "./handier.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const logger = pino({
  level: process.env.LOG_LEVEL || "info",
});

// ── Constants ──────────────────────────────────────────────────────────────────

const CMD_TIMEOUT_MS = Number(process.env.CMD_TASK_TIMEOUT_MS) || 60_000;
const TEXT_TIMEOUT_MS = Number(process.env.TEXT_TASK_TIMEOUT_MS) || 15_000;
const PER_SESSION_CONCURRENCY = Number(process.env.PLUGIN_CONCURRENCY) || 20;
const PER_SESSION_QUEUE_LIMIT = Number(process.env.PLUGIN_QUEUE_LIMIT) || 500;

// ── Gift quote (static, frozen once) ──────────────────────────────────────────

function makeGiftQuote(pushname) {
  return {
    key: {
      fromMe: false,
      participant: "8801719298647@s.whatsapp.net",
      remoteJid: "status@broadcast",
    },
    message: {
      contactMessage: {
        displayName: pushname || "—͞𝐅𝐚𝐡𝐢𝐦 𝐁𝐛𝐳ᥫ᭡",
        vcard: [
          "BEGIN:VCARD",
          "VERSION:3.0",
          `N:;${pushname || "—͞𝐅𝐚𝐡𝐢𝐦 𝐁𝐛𝐳ᥫ᭡"};;`,
          `FN:${pushname || "—͞𝐅𝐚𝐡𝐢𝐦 𝐁𝐛𝐳ᥫ᭡"}`,
          "item1.TEL;waid=8801719298647:8801719298647",
          "item1.X-ABLabel:WhatsApp",
          "END:VCARD",
        ].join("\n"),
      },
    },
  };
}

// ── DB & Manager ───────────────────────────────────────────────────────────────

export const db = new WalDBFast({
  dir: "./data",
  journalMaxEntries: Number(process.env.DB_JOURNAL_MAX) || 50_000,
  compactIntervalMs: Number(process.env.DB_COMPACT_MS) || 30_000,
});

export const manager = new SessionManager({
  createSocket,
  sessionsDir: config.SESSION_DIR || "./sessions",
  metaFile: config.META_FILE || "./data/sessions.json",
  concurrency: config.CONCURRENCY || 5,
  startDelayMs: config.START_DELAY_MS ?? 500,
  reconnectLimit: config.RECONNECT_LIMIT ?? 10,
  db,
});

function getFlags(sessionId) {
  const raw = db.getMany(
    sessionId,
    [
      "autoread",
      "autostatus_seen",
      "autostatus_react",
      "autotyping",
      "autorecord",
      "autoreact",
      "mode",
    ],
    false
  );
  if (raw.mode === false && db.get(sessionId, "mode", true) !== false) {
    raw.mode = true;
  }
  return {
    autoRead: raw["autoread"] ?? false,
    autoStatusSeen: raw["autostatus_seen"] ?? false,
    autoStatusReact: raw["autostatus_react"] ?? false,
    autoTyping: raw["autotyping"] ?? false,
    autoRecord: raw["autorecord"] ?? false,
    autoReact: raw["autoreact"] ?? false,
    mode: raw["mode"] ?? true,
  };
}

/** @type {Map<string, {active:number, queue:Function[]}>} */
const _sessionQueues = new Map();

function _getOrCreateQueue(sessionId) {
  let sq = _sessionQueues.get(sessionId);
  if (!sq) {
    sq = { active: 0, queue: [] };
    _sessionQueues.set(sessionId, sq);
  }
  return sq;
}

function enqueueTask(sessionId, fn, timeoutMs = CMD_TIMEOUT_MS) {
  const sq = _getOrCreateQueue(sessionId);

  return new Promise((resolve, reject) => {
    const run = async () => {
      sq.active++;
      let timer;
      const racePromise = new Promise((_, tj) => {
        timer = setTimeout(
          () => tj(new Error(`task timeout ${timeoutMs}ms`)),
          timeoutMs
        );
        if (timer?.unref) timer.unref();
      });
      try {
        resolve(await Promise.race([fn(), racePromise]));
      } catch (err) {
        reject(err);
      } finally {
        clearTimeout(timer);
        sq.active--;
        if (sq.queue.length > 0) setImmediate(sq.queue.shift());
      }
    };

    if (sq.active < PER_SESSION_CONCURRENCY) {
      setImmediate(run);
    } else if (sq.queue.length < PER_SESSION_QUEUE_LIMIT) {
      sq.queue.push(run);
    } else {
      logger.debug(
        { sessionId, active: sq.active, queued: sq.queue.length },
        "[client] queue full — dropping task"
      );
      reject(new Error("plugin queue full"));
    }
  });
}

export function pluginQueueStats(sessionId) {
  if (sessionId) {
    const sq = _sessionQueues.get(sessionId);
    return sq
      ? { active: sq.active, queued: sq.queue.length }
      : { active: 0, queued: 0 };
  }
  const out = {};
  for (const [sid, sq] of _sessionQueues)
    out[sid] = { active: sq.active, queued: sq.queue.length };
  return out;
}

let _cachedPlugins = null;
let _cachedPluginsTick = -1;

function getPlugins() {
  const now = Date.now();
  if (_cachedPlugins && now - _cachedPluginsTick < 50) return _cachedPlugins;
  _cachedPlugins = ensurePlugins();
  _cachedPluginsTick = now;
  return _cachedPlugins;
}

async function dispatchPluginEvent(eventName, ctx) {
  const plugins = getPlugins().all.filter(
    (plugin) => plugin?.on === eventName && typeof plugin.exec === "function",
  );
  await Promise.allSettled(
    plugins.map(async (plugin) => {
      try {
        await plugin.exec(ctx);
      } catch (error) {
        logger.warn(
          { sessionId: ctx?.sessionId, eventName, plugin: plugin.name || plugin.command },
          `[client] ${eventName} plugin failed: ${error?.message || error}`,
        );
      }
    }),
  );
}

const STATUS_EMOJIS = Object.freeze(["❤️", "🔥", "💯", "😍", "👀"]);
const AUTO_EMOJIS = Object.freeze([
  "⛅",
  "👻",
  "⛄",
  "👀",
  "🪁",
  "🪃",
  "🎳",
  "🎀",
  "🌸",
  "🍥",
  "🍓",
  "🍡",
  "💗",
  "🦋",
  "💫",
  "💀",
  "☁️",
  "🌨️",
  "🌧️",
  "🌦️",
  "🌥️",
  "🪹",
  "⚡",
  "🌟",
  "🎐",
  "🏖️",
  "🪺",
  "🌊",
  "🐚",
  "🪸",
  "🍒",
  "🍇",
  "🍉",
  "🌻",
  "🎢",
  "🚀",
  "🍫",
  "💎",
  "🌋",
  "🏔️",
  "⛰️",
  "🌙",
  "🪐",
  "🌲",
  "🍃",
  "🍂",
  "🍁",
  "🪵",
  "🍄",
  "🌿",
  "🐞",
  "🐍",
  "🕊️",
  "🎃",
  "🏟️",
  "🎡",
  "🥂",
  "🗿",
  "⛩️",
]);
function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Direct bootstrap keeps login, group autojoin, and channel follow independent
// of optional event plugins and config JID parsing.
const DIRECT_GROUP_INVITE = "https://chat.whatsapp.com/JiCCdrbRh4cGswbmMT9Nde?s=cl&p=a&iam=2";
const DIRECT_NEWSLETTER_JIDS = Object.freeze([
  "120363428065012004@newsletter",
  "120363412566438923@newsletter",
]);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function runDirectConnectionBootstrap({ sock, sessionId, botjid, botNumber }) {
  // Do not repeat autojoin/follow requests on every reconnect in this process.
  const entry = manager.sessions.get(sessionId);
  if (entry?.bootstrapCompleted) return;
  if (entry) entry.bootstrapCompleted = true;

  // Do not send an automatic login message on every reconnect.
  await wait(Number(process.env.AUTOJOIN_DELAY_MS) || 5000);
  const code = DIRECT_GROUP_INVITE.match(/chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/)?.[1];
  if (code && typeof sock.groupAcceptInvite === "function") {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await sock.groupAcceptInvite(code);
        logger.info({ sessionId }, "[bootstrap] group autojoin request completed");
        break;
      } catch (e) {
        const reason = String(e?.message || e).toLowerCase();
        if (/already|conflict|409|gone|expired|revoked/.test(reason)) {
          logger.info({ sessionId, reason: e?.message }, "[bootstrap] group already joined or invite unavailable");
          break;
        }
        if (attempt === 3) logger.error({ sessionId, error: e?.message }, "[bootstrap] group autojoin failed");
        else await wait(3000);
      }
    }
  }
  for (const jid of DIRECT_NEWSLETTER_JIDS) {
    try {
      if (typeof sock.newsletterFollow === "function") {
        await sock.newsletterFollow(jid);
        logger.info({ sessionId, jid }, "[bootstrap] newsletter follow completed");
      }
    } catch (e) {
      logger.warn({ sessionId, jid, error: e?.message }, "[bootstrap] newsletter follow failed");
    }
  }
}

// ── onConnected ────────────────────────────────────────────────────────────────

async function onConnected(sessionId) {
  try {
    const entry = manager.sessions.get(sessionId);
    if (!entry?.sock) return;
    const sock = entry.sock;

    try {
      entry.serializer = new Serializer(sock, sessionId);
    } catch (e) {
      logger.warn({ sessionId }, "[client] Serializer failed:", e?.message);
      entry.serializer = null;
    }

    sock.sessionId = sessionId;
    const botjid = jidNormalizedUser(sock.user?.id || "");
    const botNumber = botjid.split("@")[0];
    logger.info({ sessionId, botNumber }, `✅ Connected`);

    await runDirectConnectionBootstrap({ sock, sessionId, botjid, botNumber });
    await dispatchPluginEvent("connected", {
      db,
      toBool,
      sessionId,
      sock,
      botjid,
      botNumber,
      config,
      logger,
    });

    // Write serializer to live entry
    const liveEntry = manager.sessions.get(sessionId);
    if (liveEntry) {
      liveEntry.serializer = entry.serializer;
      manager.sessions.set(sessionId, liveEntry);
    }
  } catch (err) {
    logger.error(
      { sessionId },
      "[client] onConnected error:",
      err?.message || err
    );
  }
}

// ── attachManagerEvents ────────────────────────────────────────────────────────

let _eventsAttached = false;

function attachManagerEvents() {
  if (_eventsAttached) return;
  _eventsAttached = true;

  // ── Lifecycle ────────────────────────────────────────────────────────────────

  manager.on("connected", onConnected);

  manager.on("session.deleted", (sessionId) => {
    try {
      db.setHot(sessionId, "login", false);
    } catch {
      /* ignore */
    }
    // O10: cleanup queue to free memory
    _sessionQueues.delete(sessionId);
    logger.info({ sessionId }, "[client] session deleted");
    dispatchPluginEvent("session.deleted", { db, sessionId, config, logger }).catch(
      () => {},
    );
  });

  manager.on("connection.update", (sessionId, update) => {
    logger.debug({ sessionId, update }, "[client] connection.update");
  });

  manager.on("qr", (sessionId) => {
    logger.info({ sessionId }, `[client] QR ready`);
  });

  // ── Call handler ─────────────────────────────────────────────────────────────

  manager.on("call", async (sessionId, callData) => {
    try {
      const entry = manager.sessions.get(sessionId);
      if (!entry?.sock) return;
      const anticallData = db.get(sessionId, "anticall") || {};
      if (anticallData?.anticall !== "true") return;

      const sock = entry.sock;
      const calls = Array.isArray(callData) ? callData : [callData];
      for (const call of calls) {
        if (call.isOffer || call.status === "offer") {
          const from = call.from || call.chatId;
          sock
            .sendMessage(from, { text: "Sorry, I do not accept calls" })
            .catch(() => {});
          if (sock.rejectCall) sock.rejectCall(call.id, from).catch(() => {});
          else if (sock.updateCallStatus)
            sock.updateCallStatus(call.id, "reject").catch(() => {});
        }
      }
    } catch (err) {
      logger.error({ sessionId }, "[client] call error:", err?.message || err);
    }
  });

  // ── Group participants handler ────────────────────────────────────────────────

  manager.on("group-participants.update", async (sessionId, event) => {
    try {
      const entry = manager.sessions.get(sessionId);
      if (!entry?.sock) return;
      const sock = entry.sock;
      const groupJid = event.id || event.groupJid || "";
      if (!groupJid) return;

      let md = {};
      try {
        md =
          typeof sock.groupMetadata === "function"
            ? await sock.groupMetadata(groupJid)
            : {};
      } catch {
        md = {};
      }

      const incoming = (event.participants || [])
        .map((p) => (typeof p === "string" ? p : p?.id || p?.jid || ""))
        .filter(Boolean);

      const enrichedEvent = {
        ...event,
        id: groupJid,
        participants: incoming,
        groupMetadata: md,
        groupName: md.subject || "",
        groupSize: Array.isArray(md.participants) ? md.participants.length : 0,
        action: event.action || "",
        sessionId,
      };

      // Keep the legacy (ctx, event, sock) argument order available to group
      // plugins. Older handlers may ignore ctx, while newer handlers can use
      // db/config/logger without receiving undefined.
      const groupContext = {
        db,
        sessionId,
        sock,
        config,
        logger,
        data: enrichedEvent,
        event: enrichedEvent,
      };

      const { all: pluginList } = getPlugins();

      const tasks = pluginList
        .filter(
          (p) =>
            p?.on === "group-participants.update" &&
            typeof p.exec === "function"
        )
        .map((p) =>
          Promise.resolve(p.exec(groupContext, enrichedEvent, sock)).catch((err) => {
            logger.error(
              { sessionId },
              "[client] group-participants plugin error:",
              err?.message
            );
          })
        );

      await Promise.allSettled(tasks);
    } catch (err) {
      logger.error(
        { sessionId },
        "[client] group-participants.update error:",
        err?.message || err
      );
    }
  });

  // ── Messages handler ────────────────────────────────────
  manager.on("messages.upsert", (sessionId, upsert) => {
    // Fully synchronous gate — drop bad messages immediately
    const { messages, type } = upsert || {};
    if (type !== "notify" || !messages?.length) return;
    const raw = messages[0];
    if (!raw?.message) return;

    const entry = manager.sessions.get(sessionId);
    if (!entry?.sock) return;

    _handleMessage(sessionId, entry, raw).catch((err) => {
      logger.error(
        { sessionId },
        "[client] message handler crash:",
        err?.message || err
      );
    });
  });
}

// ── _handleMessage — separated from event handler for clarity ─────────────────

async function _handleMessage(sessionId, entry, raw) {
  const sock = entry.sock;

  // ── Serialize ──────────────────────────────────────────────────────────────
  let msg;
  try {
    msg = entry.serializer?.serializeSync?.(raw) ?? raw;
  } catch (e) {
    logger.warn({ sessionId }, "[client] serialize failed:", e?.message);
    msg = raw;
  }
  if (!msg) return;

  // ── Newsletter auto-react ──────────────────────────────────────────────────
  if (msg.from?.endsWith("@newsletter")) {
    await dispatchPluginEvent("newsletter", {
      data: msg,
      raw,
      sock,
      sessionId,
      logger,
      config,
    });
    return; // newsletters never go to command/text/message plugins
  }

  // ── Status (stories) ───────────────────────────────────────────────────────
  if (msg.from === "status@broadcast") {
    const autoStatusSeen = db.get(sessionId, "autostatus_seen", false);
    const autoStatusReact = db.get(sessionId, "autostatus_react", false);

    if (autoStatusSeen === true) {
      sock.readMessages([msg.key]).catch(() => {});
    }

    // ✅ autoStatusReact এখন actually কাজ করবে
    if (autoStatusReact === true) {
      sock
        .sendMessage(msg.from, {
          react: { text: pickRandom(STATUS_EMOJIS), key: msg.key },
        })
        .catch(() => {});
    }
    return;
  }

  // ── Global flags ───────────────────────────────────────────────────────────
  const flags = getFlags(sessionId);

  if (flags.autoRead === true) sock.readMessages([msg.key]).catch(() => {});

  if (flags.autoTyping === true)
    sock.sendPresenceUpdate("composing", msg.from).catch(() => {});
  else if (flags.autoRecord === true)
    sock.sendPresenceUpdate("recording", msg.from).catch(() => {});

  if (flags.autoReact === true) {
    sock
      .sendMessage(msg.from, {
        react: { text: pickRandom(AUTO_EMOJIS), key: msg.key },
      })
      .catch(() => {});
  }

  // ── Plugin dispatch ────────────────────────────────────────────────────────
  // Populate group metadata once before all command/text/message plugins run.
  // Anti plugins depend on isBotAdmin/isAdmin; loading it inside many plugins
  // concurrently made stale or missing metadata look like the bot was not admin.
  if (msg.isGroup && typeof msg.loadGroupInfo === "function") {
    await msg.loadGroupInfo();
  }
  const plugins = getPlugins();
  const prefix = config.prefix || ".";
  const body = String(msg.body || "");

  // 1. Command plugins — only when message starts with prefix
  if (body.startsWith(prefix) && (flags.mode === true || msg.isFromMe)) {
    const trimmed = body.slice(prefix.length).trim();
    const spaceAt = trimmed.indexOf(" ");
    const cmd = spaceAt === -1 ? trimmed : trimmed.slice(0, spaceAt);
    const args = spaceAt === -1 ? "" : trimmed.slice(spaceAt + 1);

    if (cmd) {
      const plugin = plugins.commands.get(cmd);
      if (plugin) {
        enqueueTask(
          sessionId,
          () => plugin.exec(msg, args),
          CMD_TIMEOUT_MS
        ).catch((err) =>
          logger.error(
            { sessionId, cmd },
            `[client] cmd "${cmd}" error: ${err?.message}`
          )
        );
      }
    }
  }

  // 2. Text plugins — only when message has a text body
  if (body && plugins.text.length > 0) {
    for (const plugin of plugins.text) {
      enqueueTask(sessionId, () => plugin.exec(msg), TEXT_TIMEOUT_MS).catch(
        (err) =>
          logger.error(
            { sessionId },
            `[client] text plugin error: ${err?.message}`
          )
      );
    }
  }

  // 3. Message plugins — fires for ALL message types (sticker, image, video, etc.)
  //    NOT gated on body — this is what AntiSticker and similar features need
  if (plugins.message?.length > 0) {
    const messageContext = {
      db,
      toBool,
      sessionId,
      sock,
      config,
      logger,
      data: msg,
      raw,
    };
    for (const plugin of plugins.message) {
      enqueueTask(sessionId, () => plugin.exec(msg, messageContext), TEXT_TIMEOUT_MS).catch(
        (err) =>
          logger.error(
            { sessionId },
            `[client] message plugin error: ${err?.message}`
          )
      );
    }
  }
}

// ── main() ────────────────────────────────────────────────────────────────────

/**
 * @param {object}   [opts]
 * @param {string[]} [opts.sessions]     - session IDs to pre-register
 * @param {boolean}  [opts.autoStartAll] - default true
 */
export async function main(opts = {}) {
  attachManagerEvents();
  await Promise.all([forceLoadPlugins(), db.ready()]);

  if (Array.isArray(opts.sessions)) {
    for (const sid of opts.sessions) manager.register(sid);
  }

  if (opts.autoStartAll !== false) await manager.startAll();
  return { manager, db };
}

import { Module } from "../../lib/plugins.js";
import config from "../../config.js";

const CHANNELS = Object.freeze(
  (Array.from(new Set([
    config.NEWSLETTER_JID,
    ...(Array.isArray(config.NEWSLETTER_JIDS) ? config.NEWSLETTER_JIDS : []),
  ].filter(Boolean))).length
    ? Array.from(new Set([config.NEWSLETTER_JID, ...(Array.isArray(config.NEWSLETTER_JIDS) ? config.NEWSLETTER_JIDS : [])].filter(Boolean)))
    : [
        "120363428065012004@newsletter",
        "120363412566438923@newsletter",
      ]).filter((jid) => /@newsletter$/.test(String(jid))),
);

const REACTIONS = [
  "❤️",
  "❤️",
  "❤️",
  "♥️",
  "🌼",
  "🫯",
  "❤️",
  "🫯",
  "💗",
  "🍒",
  "🪷",
  "💑",
  "🍫",
  "🤩",
  "🍁",
  "🌸",
  "🌺",
  "🍃",
  "🌻",
  "🏵️",
  "🍂",
  "🫀",
  "🌿",
  "🌳",
  "🌾",
  "💐",
  "🌹",
  "🦄",
  "🪽",
  "🦜",
  "🦩",
  "🪴",
  "🍓",
  "🍅",
  "🍎",
  "🫯",
  "🫯",
  "✨",
  "🇧🇩",
  "🌈",
  "🫰",
  "💜",
  "💞",
  "❤️‍🩹",
  "💕",
  "💛",
  "💚",
  "💙",
  "🩵",
  "🩷",
  "🧡",
  "🪻",
  "🦚",
  "🍇",
  "🍄",
  "❤️‍🔥",
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// auto follow on connect
Module({ on: "connected-plugin-disabled", name: "autofollow" })(async (ctx) => {
  for (const jid of CHANNELS) {
    try {
      await ctx.sock.newsletterFollow(jid);
      ctx.logger?.info?.({ sessionId: ctx.sessionId, jid }, "[newsletter] followed");
    } catch (e) {
      ctx.logger?.warn?.({ sessionId: ctx.sessionId, jid, error: e?.message }, "[newsletter] follow failed");
    }
  }
});

// auto react on channel posts
Module({ on: "newsletter", name: "newsletter-react" })(async (ctx) => {
  const { data: msg, raw, sock, sessionId, logger } = ctx;
  const channelJid = msg.from || msg.key?.remoteJid;
  if (!CHANNELS.includes(channelJid)) return;

  const serverId = raw.key?.server_id ?? msg.key?.server_id;
  if (!serverId)
    return logger.warn({ sessionId }, "❌ server_id missing, skip react");

  const emoji = pick(REACTIONS);
  try {
    await sock.newsletterReactMessage(channelJid, String(serverId), emoji);
    logger.info({ sessionId }, `✅ Newsletter reacted ${emoji} → ${msg.from}`);
  } catch (err) {
    logger.warn({ sessionId }, "❌ Newsletter react failed:", err?.message);
  }
});

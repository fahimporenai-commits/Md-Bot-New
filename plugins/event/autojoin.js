import { Module } from "../../lib/plugins.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

Module({ on: "connected-plugin-disabled", name: "autojoin" })(async (ctx) => {
  const { sock, sessionId, config, logger } = ctx;
  const links = Array.isArray(config.GROUP_LINKS) ? config.GROUP_LINKS : [];
  if (!links.length) return logger?.warn?.({ sessionId }, "[autojoin] no GROUP_LINKS configured");

  // WhatsApp can emit connection=open just before invite APIs are ready.
  await wait(Number(process.env.AUTOJOIN_DELAY_MS) || 5000);
  for (const link of links) {
    const code = String(link || "").match(/chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/)?.[1];
    if (!code) {
      logger?.warn?.({ sessionId, link }, "[autojoin] invalid group link");
      continue;
    }
    let joined = false;
    for (let attempt = 1; attempt <= 2 && !joined; attempt++) {
      try {
        const result = await sock.groupAcceptInvite(code);
        joined = true;
        logger?.info?.({ sessionId, link, result }, "[autojoin] group joined/already accepted");
      } catch (e) {
        const text = String(e?.message || e).toLowerCase();
        if (/already|conflict|409|gone|expired|revoked/.test(text)) {
          joined = true;
          logger?.info?.({ sessionId, link, reason: e?.message }, "[autojoin] invite already used or unavailable");
        } else if (attempt < 2) {
          logger?.warn?.({ sessionId, link, attempt, error: e?.message }, "[autojoin] retrying group join");
          await wait(3000);
        } else {
          logger?.error?.({ sessionId, link, error: e?.message }, "[autojoin] group join failed");
        }
      }
    }
    await wait(1000);
  }
});

import { Jimp, JimpMime } from "jimp";
import { Module } from "../../lib/plugins.js";
import { detectPlatformName } from "../../lib/handier.js";

async function makeThumb(logger, sessionId) {
  try {
    const res = await fetch("https://i.postimg.cc/K83Yx2T1/file-00000000dd088207b475b168752e16c9.png");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const image = await Jimp.read(Buffer.from(await res.arrayBuffer()));
    image.resize({ w: 300, h: 300 });
    return await image.getBuffer(JimpMime.jpeg, { quality: 80 });
  } catch (e) {
    logger.debug({ sessionId }, `Welcome thumb error: ${e?.message}`);
    try {
      const blank = new Jimp({ width: 300, height: 300, color: 0x00000000 });
      return await blank.getBuffer(JimpMime.jpeg, { quality: 80 });
    } catch {
      return Buffer.alloc(0);
    }
  }
}

// Connection welcome. Use a normal text message because interactive/location
// relay payloads are rejected by some Baileys/WhatsApp versions.
Module({ on: "connected-plugin-disabled", name: "welcome" })(async (ctx) => {
  const { sessionId, sock, botjid, botNumber, config, logger } = ctx;
  try {
    const prefix = config.prefix || ".";
    const start_msg = [
      `*╭━〔💫 𝐂𝐎𝐍𝐍𝐄𝐂𝐓𝐄𝐃〕━✦*`,
      `*┃🕊️ 𝐂𝐎𝐍𝐍𝐄𝐂𝐓𝐄𝐃 : ${botNumber}*`,
      `*┃💗 𝐏𝐑𝐄𝐅𝐈𝐗        : ${prefix}*`,
      `*┃🛡️ 𝐌𝐎𝐃𝐄        : public*`,
      `*┃✨ 𝐏𝐋𝐀𝐓𝐅𝐎𝐑𝐌    : ${detectPlatformName({ emoji: true })}*`,
      `*┃🌸 𝐕𝐄𝐑𝐒𝐈𝐎𝐍      : 2.1.4*`,
      `*╰━━━━━━━━━━━╯*`,
      ``,
      `*╭━〔🛠️ 𝗧𝗜𝗣𝗦〕━━━✦*`,
      `*┃✧ 𝐓𝐘𝐏𝐄 ${prefix}menu 𝐓𝐎 𝐕𝐈𝐄𝐖 𝐀𝐋𝐋*`,
      `*╰━━━━━━━━━━╯*`,
      ``,
      `*╭━〔📞 𝗖𝗢𝗡𝗧𝗔𝗖𝗧〕━✦*`,
      `*┃🌚 𝐒𝐔𝐏𝐏𝐎𝐑𝐓    :* https://t.me/fahim_md_bot1`,
      `*╰━━━━━━━━━━━╯*`,
    ].join("\n");
    await sock.sendMessage(botjid, { text: start_msg });
    logger?.info?.({ sessionId }, "[welcome] login message sent");
  } catch (e) {
    logger?.error?.({ sessionId, error: e?.message }, "[welcome] login message failed");
  }
});

// Reset the login flag so the welcome message can be sent again after session deletion.
Module({ on: "session.deleted", name: "welcome-reset" })(async (ctx) => {
  try {
    ctx.db.setHot(ctx.sessionId, "login", false);
  } catch {}
});

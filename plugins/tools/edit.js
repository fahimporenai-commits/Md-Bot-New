import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { Module } from "../../lib/plugins.js";
import { downloadContentFromMessage } from "@whiskeysockets/baileys";

const execFileAsync = promisify(execFile);
const SESSIONS = new Map();
const SESSION_TTL_MS = 7 * 60 * 1000;

const EDIT_STYLES = {
  couple: {
    key: "couple",
    label: "Couple Video",
    badge: "💗 COUPLE GOALS",
  },
  slowmo: {
    key: "slowmo",
    label: "Slowmotion Video",
    badge: "🌙 DREAM SLOWMO",
  },
  album: {
    key: "album",
    label: "Album Video",
    badge: "📸 LOVE ALBUM",
  },
  group: {
    key: "group",
    label: "Group Video",
    badge: "✨ OUR LITTLE WORLD",
  },
};

function getSock(message) {
  return message?.conn || message?.client || message?.sock || null;
}

function getChatId(message) {
  return message?.from || message?.key?.remoteJid || "";
}

function getQuoteTarget(message) {
  return (
    (typeof message?.getRaw === "function" ? message.getRaw() : null) ||
    message?.raw ||
    message?.gift ||
    undefined
  );
}

function cleanDigits(jid) {
  if (!jid) return "";
  return String(jid)
    .split("@")[0]
    .split(":")[0]
    .split("_")[0]
    .replace(/\D/g, "");
}

function toJid(raw) {
  if (!raw) return "";
  const s = String(raw).trim();
  if (s.includes("@")) return s;
  const d = cleanDigits(s);
  return d ? `${d}@s.whatsapp.net` : "";
}

function escapeFfmpegText(str = "") {
  return String(str || "")
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/%/g, "\\%")
    .trim();
}

function getMessageText(message) {
  const rawMsg = message?.raw?.message || message?.message || {};
  return String(
    message?.body ??
      message?.text ??
      message?.msg ??
      rawMsg?.conversation ??
      rawMsg?.extendedTextMessage?.text ??
      rawMsg?.imageMessage?.caption ??
      "",
  ).trim();
}

async function resolveSenderKeys(message, chatId) {
  const keys = new Set();
  const candidates = [
    message?.sender,
    message?.senderAlt,
    message?.key?.participant,
    message?.participant,
  ];

  for (const c of candidates) {
    if (!c) continue;
    keys.add(`${chatId}:${String(c).trim()}`);
    const d = cleanDigits(c);
    if (d) keys.add(`${chatId}:${d}`);
  }

  if (typeof message?.getSenderNumber === "function") {
    const resolved = await message.getSenderNumber().catch(() => null);
    const d = cleanDigits(resolved);
    if (d) keys.add(`${chatId}:${d}`);
  }

  if (chatId && !chatId.endsWith("@g.us")) {
    const chatDigits = cleanDigits(chatId);
    keys.add(`${chatId}:${chatId}`);
    if (chatDigits) keys.add(`${chatId}:${chatDigits}`);
  }

  return [...keys];
}

function findActiveSession(message, chatId) {
  for (const [key, sess] of SESSIONS.entries()) {
    if (sess.chatId !== chatId) continue;
    if (Date.now() > sess.expiresAt) {
      SESSIONS.delete(key);
      continue;
    }
    const rawCandidates = [
      message?.sender,
      message?.senderAlt,
      message?.key?.participant,
      message?.participant,
      !chatId.endsWith("@g.us") ? chatId : "",
    ].filter(Boolean);

    const msgDigits = rawCandidates.map(cleanDigits).filter(Boolean);
    const sessDigits = cleanDigits(sess.senderJid);

    if (
      sess.keys?.some((k) => {
        const kd = cleanDigits(k.split(":")[1] || "");
        return kd && msgDigits.includes(kd);
      }) ||
      (sessDigits && msgDigits.includes(sessDigits))
    ) {
      return { key, session: sess };
    }
  }
  return null;
}

async function extractImageBuffer(message) {
  const rawMsg = message?.raw?.message || message?.message || {};
  const ctxQuoted =
    message?.content?.contextInfo?.quotedMessage ||
    rawMsg?.extendedTextMessage?.contextInfo?.quotedMessage ||
    null;

  const directImg =
    rawMsg?.imageMessage ||
    rawMsg?.viewOnceMessage?.message?.imageMessage ||
    rawMsg?.viewOnceMessageV2?.message?.imageMessage ||
    null;

  const quotedImg =
    ctxQuoted?.imageMessage ||
    ctxQuoted?.viewOnceMessage?.message?.imageMessage ||
    ctxQuoted?.viewOnceMessageV2?.message?.imageMessage ||
    message?.quoted?.msg ||
    null;

  const targetImg = directImg || quotedImg;
  if (!targetImg) return null;

  try {
    if (Buffer.isBuffer(message?.quoted?.buffer) && message.quoted.buffer.length > 0) {
      return message.quoted.buffer;
    }
    if (typeof message?.quoted?.download === "function") {
      const buf = await message.quoted.download();
      if (Buffer.isBuffer(buf) && buf.length > 0) return buf;
    }
    const stream = await downloadContentFromMessage(targetImg, "image");
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const buf = Buffer.concat(chunks);
    return buf.length > 0 ? buf : null;
  } catch {
    return null;
  }
}

async function extractAudioBuffer(message) {
  const rawMsg = message?.raw?.message || message?.message || {};
  const ctxQuoted =
    message?.content?.contextInfo?.quotedMessage ||
    rawMsg?.extendedTextMessage?.contextInfo?.quotedMessage ||
    null;

  const directAudio =
    rawMsg?.audioMessage ||
    rawMsg?.pttMessage ||
    rawMsg?.documentMessage ||
    null;

  const quotedAudio =
    ctxQuoted?.audioMessage ||
    ctxQuoted?.pttMessage ||
    ctxQuoted?.documentMessage ||
    message?.quoted?.msg ||
    null;

  const candidate = directAudio || quotedAudio;
  if (!candidate) return null;

  const mime = String(candidate.mimetype || "").toLowerCase();
  const fileName = String(candidate.fileName || "").toLowerCase();
  const isAudioLike =
    Boolean(rawMsg?.audioMessage || rawMsg?.pttMessage || ctxQuoted?.audioMessage || ctxQuoted?.pttMessage) ||
    mime.startsWith("audio/") ||
    /\.(mp3|m4a|aac|ogg|wav|opus)$/.test(fileName);

  if (!isAudioLike) return null;

  try {
    if (Buffer.isBuffer(message?.quoted?.buffer) && message.quoted.buffer.length > 0) {
      return message.quoted.buffer;
    }
    if (typeof message?.quoted?.download === "function") {
      const buf = await message.quoted.download();
      if (Buffer.isBuffer(buf) && buf.length > 0) return buf;
    }
    const mediaType = mime.includes("document") ? "document" : "audio";
    const stream = await downloadContentFromMessage(candidate, mediaType);
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const buf = Buffer.concat(chunks);
    return buf.length > 0 ? buf : null;
  } catch {
    return null;
  }
}

function findFallbackAudioPath() {
  const candidates = [
    path.resolve(process.cwd(), "assets", "love.mp3"),
    path.resolve(process.cwd(), "assets", "couple.mp3"),
    path.resolve(process.cwd(), "media", "love.mp3"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return "";
}

function parseStyleChoice(text = "") {
  const clean = text.trim().toLowerCase();
  if (["1", "couple", "couple video", "cp"].includes(clean)) return EDIT_STYLES.couple;
  if (["2", "slowmo", "slowmotion", "slow", "slowmotion video"].includes(clean)) {
    return EDIT_STYLES.slowmo;
  }
  if (["3", "album", "album video"].includes(clean)) return EDIT_STYLES.album;
  if (["4", "group", "group video", "grp"].includes(clean)) return EDIT_STYLES.group;
  return null;
}

function buildStyleFilter({ styleKey, imgCount, clipDur, titleText, footerText }) {
  const safeTitle = escapeFfmpegText(titleText);
  const safeFooter = escapeFfmpegText(footerText);
  const fadeOutStart = Math.max(0.1, Number((clipDur - 0.35).toFixed(2)));

  let filterComplex = "";
  const clipLabels = [];

  for (let idx = 0; idx < imgCount; idx++) {
    const label = `v${idx}`;

    if (styleKey === "group") {
      // Blue & pink romantic backdrop + centered framed card + star/badge accents (video_1 inspired)
      const bgColor = idx % 2 === 0 ? "0x0e63c9" : "0xd94b8c";
      const tiltExpr = idx % 2 === 0 ? "sin(t*2.2)*0.03" : "cos(t*2.2)*0.03";
      const cardScale = "0.86+0.05*sin(t*2.5)";

      filterComplex +=
        `color=c=${bgColor}:s=720x1280:d=${clipDur}:r=30[bg${idx}];` +
        `[${idx}:v]scale=520:680:force_original_aspect_ratio=increase,crop=520:680,` +
        `pad=540:700:10:10:color=0xffffff@0.92,setsar=1[card${idx}];` +
        `[card${idx}]scale=iw*(${cardScale}):ih*(${cardScale}):eval=frame,rotate=${tiltExpr}:fillcolor=none:ow=rotw(iw):oh=roth(ih)[rot${idx}];` +
        `[bg${idx}][rot${idx}]overlay=(W-w)/2:(H-h)/2-25:shortest=1,` +
        `drawbox=x=240:y=66:w=240:h=54:color=0x111827@0.75:t=fill,` +
        `drawtext=text='Our Little World':fontcolor=0xff9ce3:fontsize=26:x=(w-text_w)/2:y=80[${label}];`;
    } else if (styleKey === "slowmo") {
      // Smooth dream slow-motion pan & soft pastel glow
      const zoomExpr = `1.05+0.06*t/${clipDur}`;
      const panX = idx % 2 === 0 ? "(iw-720)*(t/" + clipDur + ")" : "(iw-720)*(1-t/" + clipDur + ")";
      filterComplex +=
        `[${idx}:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,` +
        `scale=iw*(${zoomExpr}):ih*(${zoomExpr}):eval=frame,` +
        `crop=720:1280:${panX}:(ih-1280)/2,` +
        `gblur=sigma=0.8:steps=1,eq=saturation=1.18:brightness=0.04:contrast=1.04,` +
        `fade=t=in:st=0:d=0.45,fade=t=out:st=${fadeOutStart}:d=0.35,setsar=1[${label}];`;
    } else if (styleKey === "album") {
      // Polaroid / photo album card over soft rose-lavender background
      const albumBg = idx % 2 === 0 ? "0x2b1038" : "0x3b0d29";
      const yShift = idx % 2 === 0 ? "-30+14*sin(t*2)" : "-30-14*sin(t*2)";
      filterComplex +=
        `color=c=${albumBg}:s=720x1280:d=${clipDur}:r=30[abg${idx}];` +
        `[${idx}:v]scale=560:740:force_original_aspect_ratio=increase,crop=560:740,` +
        `pad=592:830:16:16:color=0xfff5f8,` +
        `drawtext=text='✦ MEMORY #${idx + 1} ✦':fontcolor=0x5c1638:fontsize=22:x=(w-text_w)/2:y=780,setsar=1[pol${idx}];` +
        `[abg${idx}][pol${idx}]overlay=(W-w)/2:(H-h)/2+(${yShift}):shortest=1[${label}];`;
    } else {
      // Default 'couple': energetic romantic zoom + beat shake + rose-magenta tint
      const shakeX = idx % 2 === 0 ? "sin(t*18)*10" : "cos(t*18)*10";
      const shakeY = idx % 2 === 0 ? "cos(t*14)*6" : "sin(t*14)*6";
      const zoomExpr = idx % 2 === 0 ? "1.06+0.08*sin(t*1.4)" : "1.12-0.07*cos(t*1.4)";

      filterComplex +=
        `[${idx}:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,` +
        `scale=iw*(${zoomExpr}):ih*(${zoomExpr}):eval=frame,` +
        `crop=720:1280:(iw-720)/2+(${shakeX}):(ih-1280)/2+(${shakeY}),` +
        `eq=saturation=1.25:contrast=1.08:brightness=0.03,` +
        `colorbalance=rs=0.08:gs=-0.04:bs=0.12,` +
        `fade=t=in:st=0:d=0.35,fade=t=out:st=${fadeOutStart}:d=0.35,setsar=1[${label}];`;
    }

    clipLabels.push(`[${label}]`);
  }

  filterComplex += `${clipLabels.join("")}concat=n=${imgCount}:v=1:a=0[concatv];`;

  filterComplex +=
    `[concatv]drawbox=x=0:y=1145:w=720:h=135:color=0x1f0618@0.65:t=fill,` +
    `drawtext=text='${safeTitle}':fontcolor=0xffd6eb:fontsize=34:x=(w-text_w)/2:y=1164,` +
    `drawtext=text='${safeFooter}':fontcolor=0xffffff@0.92:fontsize=20:x=(w-text_w)/2:y=1212[outv]`;

  return filterComplex;
}

async function renderStyledVideo({ photos, styleKey, titleText, audioBuffer }) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vdoedit-"));
  const outPath = path.join(tmpDir, `out-${crypto.randomBytes(4).toString("hex")}.mp4`);

  try {
    const imgPaths = [];
    for (let i = 0; i < photos.length; i++) {
      const p = path.join(tmpDir, `img-${i}.jpg`);
      await fs.promises.writeFile(p, photos[i]);
      imgPaths.push(p);
    }

    const clipDur = styleKey === "slowmo" ? 4.8 : 4.0;
    const totalDur = (imgPaths.length * clipDur).toFixed(2);
    const styleInfo = EDIT_STYLES[styleKey] || EDIT_STYLES.couple;
    const chosenTitle = titleText || styleInfo.label;

    let audioPath = "";
    if (audioBuffer && Buffer.isBuffer(audioBuffer) && audioBuffer.length > 0) {
      audioPath = path.join(tmpDir, "user-song.mp3");
      await fs.promises.writeFile(audioPath, audioBuffer);
    } else {
      audioPath = findFallbackAudioPath();
    }

    let filterComplex = buildStyleFilter({
      styleKey: styleInfo.key,
      imgCount: imgPaths.length,
      clipDur,
      titleText: chosenTitle,
      footerText: `${styleInfo.label}  •  Fahim Bbz`,
    });

    const inputArgs = [];
    for (const p of imgPaths) {
      inputArgs.push("-loop", "1", "-t", String(clipDur), "-i", p);
    }

    const ffmpegArgs = ["-y", ...inputArgs];

    if (audioPath) {
      ffmpegArgs.push("-stream_loop", "-1", "-i", audioPath);
      const fadeStart = Math.max(0, Number(totalDur) - 1.2).toFixed(2);
      filterComplex += `;[${imgPaths.length}:a]atrim=0:${totalDur},asetpts=PTS-STARTPTS,afade=t=out:st=${fadeStart}:d=1.2[outa]`;
      ffmpegArgs.push(
        "-filter_complex",
        filterComplex,
        "-map",
        "[outv]",
        "-map",
        "[outa]",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-shortest",
        outPath,
      );
    } else {
      ffmpegArgs.push(
        "-f",
        "lavfi",
        "-t",
        totalDur,
        "-i",
        "anullsrc=channel_layout=stereo:sample_rate=44100",
        "-filter_complex",
        filterComplex,
        "-map",
        "[outv]",
        "-map",
        `${imgPaths.length}:a`,
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        outPath,
      );
    }

    await execFileAsync("ffmpeg", ffmpegArgs, { maxBuffer: 30 * 1024 * 1024 });
    return await fs.promises.readFile(outPath);
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

Module({
  command: "edit",
  aliases: ["vdoedit", "videoedit", "am"],
  package: "fun",
  description: "Choose edit style (couple, slowmotion, album, group), send photos & optional song to generate video",
})(async (message) => {
  const sock = getSock(message);
  const chatId = getChatId(message);
  const quoted = getQuoteTarget(message);
  if (!sock || !chatId) return;

  const keys = await resolveSenderKeys(message, chatId);
  const primaryKey = keys[0] || `${chatId}:${message?.sender || "unknown"}`;
  const senderJid = toJid(message?.sender || message?.senderAlt || "");

  const menuMsg = await sock.sendMessage(
    chatId,
    {
      text:
        `🎬 *PREMIUM VIDEO EDIT STUDIO* 🎬\n\n` +
        `কোন স্টাইলে ভিডিও এডিট করতে চান তার *নাম্বার বা নাম* লিখে এই মেসেজে রিপ্লাই দিন:\n\n` +
        `1️⃣ *Couple Video* (রোমান্টিক কাপল জুম ও বিট শেক)\n` +
        `2️⃣ *Slowmotion Video* (স্মুথ স্লো-মোশন ও ড্রিম গ্লো)\n` +
        `3️⃣ *Album Video* (ফ্রেম/মেমোরি অ্যালবাম স্লাইডশো)\n` +
        `4️⃣ *Group Video* (ব্লু-পিংক ব্যাকগ্রাউন্ড ও স্টার ফ্রেম স্টাইল)\n\n` +
        `👉 _যেমন: \`1\` বা \`4\` বা \`group\` লিখে রিপ্লাই দিন।_`,
    },
    quoted ? { quoted } : {},
  );

  SESSIONS.set(primaryKey, {
    step: "await_style",
    chatId,
    keys,
    senderJid,
    styleKey: "couple",
    photos: [],
    titleText: "",
    audioBuffer: null,
    awaitingMsgId: menuMsg?.key?.id || "",
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
});

Module({
  on: "message",
  package: "fun",
  description: "Handle multi-step style, photo, song, and caption inputs for .edit",
})(async (message) => {
  const sock = getSock(message);
  const chatId = getChatId(message);
  if (!sock || !chatId) return;

  const found = findActiveSession(message, chatId);
  if (!found) return;

  const msgId = message?.key?.id || "";
  if (msgId && msgId === found.session.awaitingMsgId) return;

  const text = getMessageText(message);
  if (text && /^[./!]/.test(text)) return;

  const { key: senderKey, session } = found;
  const quoteTarget = getQuoteTarget(message);

  // Step 1: Style choice
  if (session.step === "await_style") {
    if (!text) return;
    const chosen = parseStyleChoice(text);
    if (!chosen) {
      await sock.sendMessage(
        chatId,
        {
          text: `⚠️ সঠিক অপশন দিন: \`1\` (*Couple Video*), \`2\` (*Slowmotion Video*), \`3\` (*Album Video*), অথবা \`4\` (*Group Video*)।`,
        },
        quoteTarget ? { quoted: quoteTarget } : {},
      );
      return;
    }

    session.styleKey = chosen.key;
    session.step = "await_photos";
    session.expiresAt = Date.now() + SESSION_TTL_MS;

    const photoPrompt = await sock.sendMessage(
      chatId,
      {
        text:
          `🎨 *Style:* *${chosen.label}*\n\n` +
          `📸 এখন ভিডিওর জন্য *ছবি* পাঠান!\n` +
          `এই মেসেজের *Reply* করে ১টি বা একাধিক ছবি দিন *(ছবি দেওয়া শেষ হলে \`done\` লিখে রিপ্লাই দিন)*।`,
      },
      quoteTarget ? { quoted: quoteTarget } : {},
    );
    session.awaitingMsgId = photoPrompt?.key?.id || "";
    SESSIONS.set(senderKey, session);
    return;
  }

  // Step 2: Collect photos
  if (session.step === "await_photos") {
    const imgBuf = await extractImageBuffer(message);
    if (imgBuf) {
      if (session.photos.length < 8) {
        session.photos.push(imgBuf);
      }
      session.expiresAt = Date.now() + SESSION_TTL_MS;

      const askMore = await sock.sendMessage(
        chatId,
        {
          text:
            `✅ *${session.photos.length}টি ছবি নেওয়া হয়েছে!*\n\n` +
            `আরও ছবি থাকলে এই মেসেজের *Reply* করে দিন, অথবা পরের ধাপে যেতে \`done\` লিখে রিপ্লাই দিন।`,
        },
        quoteTarget ? { quoted: quoteTarget } : {},
      );
      session.awaitingMsgId = askMore?.key?.id || "";
      SESSIONS.set(senderKey, session);
      return;
    }

    const lower = text.toLowerCase();
    if (lower === "done" || lower === "next") {
      if (!session.photos.length) {
        await sock.sendMessage(
          chatId,
          { text: `⚠️ অন্তত ১টি ছবি রিপ্লাই করে পাঠিয়ে তারপর \`done\` লিখুন!` },
          quoteTarget ? { quoted: quoteTarget } : {},
        );
        return;
      }

      session.step = "await_song";
      session.expiresAt = Date.now() + SESSION_TTL_MS;
      const songPrompt = await sock.sendMessage(
        chatId,
        {
          text:
            `🎵 এখন ভিডিওতে দেওয়ার জন্য একটি *গান / অডিও* এই মেসেজের *Reply* করে পাঠান!\n` +
            `*(গান না দিতে চাইলে \`skip\` লিখে রিপ্লাই দিন)*`,
        },
        quoteTarget ? { quoted: quoteTarget } : {},
      );
      session.awaitingMsgId = songPrompt?.key?.id || "";
      SESSIONS.set(senderKey, session);
      return;
    }

    await sock.sendMessage(
      chatId,
      { text: `⚠️ দয়া করে এই মেসেজের *Reply* করে ছবি পাঠান অথবা \`done\` লিখুন।` },
      quoteTarget ? { quoted: quoteTarget } : {},
    );
    return;
  }

  // Step 3: Optional song/audio or skip
  if (session.step === "await_song") {
    const lower = text.toLowerCase();
    if (lower === "skip" || lower === "no") {
      session.audioBuffer = null;
    } else {
      const audioBuf = await extractAudioBuffer(message);
      if (!audioBuf) {
        await sock.sendMessage(
          chatId,
          {
            text: `⚠️ অডিও/গান পাওয়া যায়নি! দয়া করে এই মেসেজের *Reply* করে একটি গান/অডিও পাঠান অথবা \`skip\` লিখুন।`,
          },
          quoteTarget ? { quoted: quoteTarget } : {},
        );
        return;
      }
      session.audioBuffer = audioBuf;
    }

    session.step = "await_title";
    session.expiresAt = Date.now() + SESSION_TTL_MS;
    const titlePrompt = await sock.sendMessage(
      chatId,
      {
        text:
          `✍️ ভিডিওর নিচে কী লেখা/ক্যাপশন রাখতে চান তা লিখে এই মেসেজে রিপ্লাই দিন *(ডিফল্ট রাখতে \`skip\` লিখুন)*।`,
      },
      quoteTarget ? { quoted: quoteTarget } : {},
    );
    session.awaitingMsgId = titlePrompt?.key?.id || "";
    SESSIONS.set(senderKey, session);
    return;
  }

  // Step 4: Bottom caption & render video
  if (session.step === "await_title") {
    if (!text) return;
    SESSIONS.delete(senderKey);

    const isSkip = ["skip", "no", "default"].includes(text.toLowerCase());
    const styleInfo = EDIT_STYLES[session.styleKey] || EDIT_STYLES.couple;
    const customTitle = isSkip ? styleInfo.label : text.slice(0, 42);

    await sock.sendMessage(
      chatId,
      {
        text: `🎞️ *${styleInfo.label}* তৈরি হচ্ছে... একটু অপেক্ষা করুন!`,
      },
      quoteTarget ? { quoted: quoteTarget } : {},
    );

    try {
      const videoBuffer = await renderStyledVideo({
        photos: session.photos,
        styleKey: session.styleKey,
        titleText: customTitle,
        audioBuffer: session.audioBuffer,
      });

      const mentions = session.senderJid ? [session.senderJid] : [];
      await sock.sendMessage(
        chatId,
        {
          video: videoBuffer,
          mimetype: "video/mp4",
          caption:
            `🎬 *${styleInfo.label} Ready!* ✨\n` +
            `📝 *Caption:* ${customTitle}\n` +
            `> *Developer:* Fahim Bbz`,
          ...(mentions.length ? { mentions } : {}),
        },
        quoteTarget ? { quoted: quoteTarget } : {},
      );
    } catch (err) {
      console.error("[videoedit] error:", err);
      await sock.sendMessage(
        chatId,
        {
          text: `❌ ভিডিও তৈরি করতে সমস্যা হয়েছে। সার্ভারে \`ffmpeg\` ঠিকমতো কাজ করছে কি না চেক করুন।`,
        },
        quoteTarget ? { quoted: quoteTarget } : {},
      );
    }
  }
});
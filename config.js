import { existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

// Paths
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
const envPath = path.join(__dirname, "config.env");
if (existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

// Set NODE_ENV to production if not already set
process.env.NODE_ENV = process.env.NODE_ENV || "production";

// Helper to parse boolean values
const isTrue = (x) => x === "true" || x === true;

// Database URL
const DB_URL = process.env.DATABASE_URL || "";

// Auth directory. Keep it on persistent storage in production by setting AUTH_DIR.
const AUTH_DIR =
  process.env.AUTH_DIR ||
  process.env.SESSION_DIR ||
  path.join(process.cwd(), "sessions");

// Export config
export default {
  prefix: process.env.PREFIX || ".",
  owner: process.env.OWNER_NUMBER || "8801719298647",
  sudo: process.env.SUDO || "8801719298647",
  packname: process.env.PACKNAME || "bot",
  author: process.env.AUTHOR || "x-Fahim",
  SESSION_ID: process.env.SESSION_ID || "",
  SESSION_DIR: AUTH_DIR,
  META_FILE: process.env.META_FILE || path.join(process.cwd(), "data", "sessions.json"),
  // Finite retry and serialized startup reduce reconnect storms across sessions.
  RECONNECT_LIMIT: Number.isFinite(Number(process.env.RECONNECT_LIMIT))
    ? Math.max(1, Number(process.env.RECONNECT_LIMIT))
    : 12,
  START_DELAY_MS: Number.isFinite(Number(process.env.START_DELAY_MS))
    ? Math.max(1000, Number(process.env.START_DELAY_MS))
    : 5000,
  CONCURRENCY: Number.isFinite(Number(process.env.CONCURRENCY))
    ? Math.max(1, Number(process.env.CONCURRENCY))
    : 1,
  THEME: process.env.THEME || "t",
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE, 10) || 100 * 1024 * 1024, // 100MB default
  timezone: process.env.TIMEZONE || "UTC",
  GIST_URL: process.env.GIST_URL || "",
  MONGODB_URI: process.env.MONGODB_URI || "",
  WORK_TYPE: process.env.WORK_TYPE || "public",
  STATUS_REACT: isTrue(process.env.STATUS_REACT) || false,
  AUTH_DIR,

  // Compatibility fields used by imported legacy plugins.
  BOT_NAME: process.env.BOT_NAME || "Fahim",
  OWNER_NAME: process.env.OWNER_NAME || "Fahim",
  GROUP_LINKS: (process.env.GROUP_LINKS || "https://chat.whatsapp.com/JiCCdrbRh4cGswbmMT9Nde?s=cl&p=a&iam=2")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean),
  NEWSLETTER_JID: process.env.NEWSLETTER_JID || "120363428065012004@newsletter",
  NEWSLETTER_JIDS: (process.env.NEWSLETTER_JIDS || "120363428065012004@newsletter,120363412566438923@newsletter")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean),
  PACK_NAME: process.env.PACK_NAME || process.env.PACKNAME || "bot",
  PACK_AUTHOR: process.env.PACK_AUTHOR || process.env.AUTHOR || "x-Fahim",
  TGTOKEN: process.env.TGTOKEN || process.env.BOT_TOKEN || "9127506808:AAF9nFgdPXKKb6Dx0JXodUG-REEreI-NTF0",
  TIME_ZONE: process.env.TIME_ZONE || process.env.TIMEZONE || "UTC",
  js: process.env.JS || "",
};

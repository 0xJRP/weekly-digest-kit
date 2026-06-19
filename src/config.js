// config.js: load .env (no external dotenv dependency) and expose typed config.
//
// We parse .env ourselves with a tiny loader so the kit has one fewer dependency
// to vet. Every value can ALSO come from a real environment variable, which is
// what lets `npm run dryrun` work non-interactively in CI or a cron job (set the
// vars, no .env file needed).
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(__dirname, "..");

/** Parse a .env file into key/value pairs. Real process.env always wins. */
export function loadEnvFile(envPath = resolve(ROOT, ".env")) {
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, "utf8");
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    // Strip matching surrounding quotes.
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    // Real environment variables take precedence over the file (CI / cron-friendly).
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadEnvFile();

function bool(v, dflt = false) {
  if (v === undefined || v === "") return dflt;
  return String(v).toLowerCase() === "true" || v === "1";
}

function num(v, dflt) {
  const n = Number(v);
  return Number.isFinite(n) ? n : dflt;
}

/** Resolve a path that may be relative to the project root. */
function path(p, dflt) {
  return resolve(ROOT, p || dflt);
}

/** The single source of truth for runtime configuration. */
export const config = {
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || "",
  // Default to the most capable Opus-tier model; overridable for high-volume use.
  model: process.env.ANTHROPIC_MODEL || "claude-opus-4-8",

  // ── The three read-only sources. Local files in this kit; in production these
  // are swapped for real pulls from Google Calendar / Gmail / a Google Sheet. ──
  sources: {
    calendarPath: path(process.env.CALENDAR_PATH, "./data/calendar.sample.json"),
    inboxPath: path(process.env.INBOX_PATH, "./data/inbox.sample.json"),
    // The metrics source is a CSV file by default, but can be a public Google
    // Sheet "publish to web" CSV URL (https://...). The loader detects which.
    metricsSource:
      process.env.METRICS_SOURCE || "./data/metrics.sample.csv",
  },

  // Who the brief is about / addressed to (shown in the digest header).
  ownerName: process.env.OWNER_NAME || "there",
  businessName: process.env.BUSINESS_NAME || "Your Business",
  currency: process.env.CURRENCY || "USD",

  // ── Delivery channel: "email", "telegram", or "none" (write to out/ only). ──
  deliveryChannel: (process.env.DELIVERY_CHANNEL || "none").toLowerCase(),

  smtp: {
    host: process.env.SMTP_HOST || "",
    port: num(process.env.SMTP_PORT, 587),
    secure: bool(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || process.env.SMTP_USER || "",
    to: process.env.DIGEST_TO || "",
  },

  telegram: {
    token: process.env.TELEGRAM_BOT_TOKEN || "",
    chatId: process.env.TELEGRAM_CHAT_ID || "",
  },

  // Global kill switch. true => every delivery path is a hard no-op; the brief
  // is still written to out/, but it is never emailed or messaged anywhere.
  // Default true so a fresh checkout, a demo, and CI never deliver to anyone.
  dryRun: bool(process.env.DRY_RUN, true),
};

export const OUT_DIR = resolve(ROOT, "out");

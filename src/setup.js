#!/usr/bin/env node
// setup.js: the friendly first-run wizard.
//
// Writes a .env file (Claude API key + the three read-only sources + who the
// brief is for + the delivery channel) and copies the sample sources into data/
// so you have your own editable copies. Designed to be run by a non-developer:
// it explains each step in plain English.
//
// It ALSO reads from environment variables, so it can run non-interactively
// (e.g. `ANTHROPIC_API_KEY=... npm run setup`). Any value already present in the
// environment is used as the default and, when --non-interactive / no TTY, is
// accepted without asking.
import { writeFileSync, copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { ROOT } from "./config.js";

const ENV_PATH = resolve(ROOT, ".env");

const SAMPLES = [
  ["data/calendar.sample.json", "data/calendar.json"],
  ["data/inbox.sample.json", "data/inbox.json"],
  ["data/metrics.sample.csv", "data/metrics.csv"],
];

const nonInteractive = !stdin.isTTY || process.argv.includes("--non-interactive");

async function run() {
  console.log("\n🐇  weekly-digest-kit setup\n");
  console.log("This creates your .env and copies the sample sources you own. Nothing is sent anywhere.\n");

  let rl = null;
  if (!nonInteractive) rl = createInterface({ input: stdin, output: stdout });

  /** Ask a question; fall back to env var / default when non-interactive. */
  async function ask(label, envKey, dflt = "") {
    const envVal = process.env[envKey];
    const fallback = envVal !== undefined && envVal !== "" ? envVal : dflt;
    if (nonInteractive) return fallback;
    const suffix = fallback ? ` [${fallback}]` : "";
    const answer = (await rl.question(`${label}${suffix}: `)).trim();
    return answer || fallback;
  }

  // ── Claude brain ────────────────────────────────────────────────────────
  console.log("── Claude (the brain) ───────────────────────────────");
  console.log("Get a key at https://console.anthropic.com/  (looks like sk-ant-...)");
  const apiKey = await ask("Anthropic API key", "ANTHROPIC_API_KEY", "");
  const model = await ask(
    "Model (claude-opus-4-8 default; claude-haiku-4-5 is cheaper/faster)",
    "ANTHROPIC_MODEL",
    "claude-opus-4-8",
  );

  // ── The three read-only sources ───────────────────────────────────────────
  console.log("\n── Your sources (read-only: you own these files) ───");
  console.log("Calendar, inbox, and metrics. The kit only READS them; it never replies, books, or edits.");
  for (const [sample, user] of SAMPLES) {
    const src = resolve(ROOT, sample);
    const dst = resolve(ROOT, user);
    if (!existsSync(dst)) {
      copyFileSync(src, dst);
      console.log(`✅ Copied ${sample} → ${user} (edit it, or swap in a real export).`);
    } else {
      console.log(`(Keeping your existing ${user}.)`);
    }
  }
  const calendarPath = await ask("Calendar source path", "CALENDAR_PATH", "./data/calendar.json");
  const inboxPath = await ask("Inbox source path", "INBOX_PATH", "./data/inbox.json");
  console.log("Metrics can be a local CSV path OR a published Google Sheet CSV URL (https://...).");
  const metricsSource = await ask("Metrics source (CSV path or URL)", "METRICS_SOURCE", "./data/metrics.csv");

  // ── Who the brief is for ──────────────────────────────────────────────────
  console.log("\n── Who the brief is for (shown in the header) ───────");
  const ownerName = await ask("Your name", "OWNER_NAME", "there");
  const businessName = await ask("Business name", "BUSINESS_NAME", "Your Business");
  const currency = await ask("Currency code (for $ formatting)", "CURRENCY", "USD");

  // ── Delivery channel ──────────────────────────────────────────────────────
  console.log("\n── Delivery channel ─────────────────────────────────");
  console.log("Where should the finished brief go? 'email', 'telegram', or 'none' (write to out/ only).");
  const deliveryChannel = (await ask("Delivery channel", "DELIVERY_CHANNEL", "none")).toLowerCase();

  // Email creds (only if email)
  console.log("\n── Email (only needed if delivering by email) ───────");
  console.log("Standard SMTP: works with Gmail app passwords, Fastmail, SendGrid SMTP, etc. Skip to use another channel.");
  const smtpHost = await ask("SMTP host (blank to skip)", "SMTP_HOST", "");
  const smtpPort = await ask("SMTP port", "SMTP_PORT", "587");
  const smtpSecure = await ask("SMTP secure (true/false)", "SMTP_SECURE", "false");
  const smtpUser = await ask("SMTP username", "SMTP_USER", "");
  const smtpPass = await ask("SMTP password / app password", "SMTP_PASS", "");
  const smtpFrom = await ask("From: address", "SMTP_FROM", smtpUser);
  const digestTo = await ask("Send the brief TO (your inbox)", "DIGEST_TO", smtpUser);

  // Telegram (only if telegram)
  console.log("\n── Telegram (only needed if delivering by Telegram) ──");
  console.log("Message @BotFather → /newbot → paste the token. Get your chat id from @userinfobot.");
  const tgToken = await ask("Telegram bot token (blank to skip)", "TELEGRAM_BOT_TOKEN", "");
  const tgChat = await ask("Telegram chat id to send to", "TELEGRAM_CHAT_ID", "");

  // ── Safety switch ───────────────────────────────────────────────────────
  // Keep DRY_RUN=true by default. Only an explicit env flag flips it here.
  const dryRun = process.env.DRY_RUN !== undefined ? process.env.DRY_RUN : "true";

  if (rl) await rl.close();

  const env = [
    "# Written by `npm run setup`. Secrets: do NOT commit this file (.gitignored).",
    "",
    `ANTHROPIC_API_KEY=${apiKey}`,
    `ANTHROPIC_MODEL=${model}`,
    "",
    "# Read-only sources. Local files here; swap in real Google Calendar / Gmail / Sheets exports.",
    `CALENDAR_PATH=${calendarPath}`,
    `INBOX_PATH=${inboxPath}`,
    `METRICS_SOURCE=${metricsSource}`,
    "",
    `OWNER_NAME=${ownerName}`,
    `BUSINESS_NAME=${businessName}`,
    `CURRENCY=${currency}`,
    "",
    "# Delivery: email | telegram | none",
    `DELIVERY_CHANNEL=${deliveryChannel}`,
    "",
    `SMTP_HOST=${smtpHost}`,
    `SMTP_PORT=${smtpPort}`,
    `SMTP_SECURE=${smtpSecure}`,
    `SMTP_USER=${smtpUser}`,
    `SMTP_PASS=${smtpPass}`,
    `SMTP_FROM=${smtpFrom}`,
    `DIGEST_TO=${digestTo}`,
    "",
    `TELEGRAM_BOT_TOKEN=${tgToken}`,
    `TELEGRAM_CHAT_ID=${tgChat}`,
    "",
    "# Global kill switch. true => the brief is built and saved to out/, but never delivered.",
    `DRY_RUN=${dryRun}`,
    "",
  ].join("\n");

  writeFileSync(ENV_PATH, env, "utf8");

  console.log(`\n✅ Wrote ${rel(ENV_PATH)}`);
  console.log("\nNext:");
  console.log("  1. Peek at data/calendar.json, data/inbox.json, data/metrics.csv (or swap in real exports).");
  console.log("  2. Run:  npm run dryrun     (builds the brief from your sources; delivers nothing)");
  console.log("  3. To deliver on a schedule, set DELIVERY_CHANNEL + DRY_RUN=false, then add a weekly cron:");
  console.log("       0 8 * * 1  cd " + ROOT + " && node src/cli.js digest --yes");
  if (!apiKey) {
    console.log("\n⚠️  No API key set: `npm run dryrun` will need ANTHROPIC_API_KEY to call Claude.");
  }
  console.log("\nDRY_RUN is on by default. The kit will never deliver to anyone until you turn it off.\n");
}

function rel(p) {
  return p.replace(ROOT + "/", "");
}

run().catch((err) => {
  console.error(`\n❌ setup failed: ${err.message}`);
  process.exitCode = 1;
});

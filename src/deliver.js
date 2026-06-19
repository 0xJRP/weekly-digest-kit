// deliver.js: the ONLY path that leaves the machine. Heavily gated.
//
// This kit is read-only on its SOURCES (it never replies, books, or edits). The
// one thing it does emit is the finished brief, to YOU, on your chosen channel.
// Even that is gated so a demo / cron-misfire / CI run can never message anyone:
//
//   Two locks must both be open before a single byte is delivered:
//     1. config.dryRun must be false (the global kill switch, default true), AND
//     2. the caller must pass an explicit `confirmed: true` (a human, or a
//        deliberately-configured scheduled run, said go).
//
// In dry-run, deliver() returns a "planned" result describing exactly what WOULD
// be sent and touches no network. Money is never involved on any path.
import nodemailer from "nodemailer";
import { config } from "./config.js";
import { weekTitle } from "./render.js";

/**
 * Build (but do not send) the delivery plan for a rendered brief.
 * @returns {{channel:string, to:string, from:string, subject:string}}
 */
export function planDelivery() {
  const channel = config.deliveryChannel;
  const subject = `Weekly brief: ${config.businessName}: ${weekTitle()}`;
  if (channel === "email") {
    return {
      channel,
      to: config.smtp.to || "(no DIGEST_TO set)",
      from: config.smtp.from || "(SMTP not configured)",
      subject,
    };
  }
  if (channel === "telegram") {
    return {
      channel,
      to: config.telegram.chatId ? `Telegram chat ${config.telegram.chatId}` : "(no TELEGRAM_CHAT_ID set)",
      from: "Telegram bot",
      subject,
    };
  }
  return { channel: "none", to: "(out/ only: no channel configured)", from: "-", subject };
}

async function sendEmail({ subject, html, text }) {
  if (!config.smtp.host || !config.smtp.user) {
    return { sent: false, reason: "smtp-not-configured" };
  }
  if (!config.smtp.to) {
    return { sent: false, reason: "no-recipient" };
  }
  const transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: { user: config.smtp.user, pass: config.smtp.pass },
  });
  const info = await transport.sendMail({
    from: config.smtp.from,
    to: config.smtp.to,
    subject,
    text,
    html,
  });
  return { sent: true, id: info.messageId };
}

async function sendTelegram({ text }) {
  if (!config.telegram.token || !config.telegram.chatId) {
    return { sent: false, reason: "telegram-not-configured" };
  }
  const url = `https://api.telegram.org/bot${config.telegram.token}/sendMessage`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: config.telegram.chatId, text }),
  });
  const json = await res.json();
  if (!json.ok) return { sent: false, reason: `telegram-error: ${json.description}` };
  return { sent: true, id: String(json.result?.message_id ?? "") };
}

/**
 * Deliver the rendered brief on the configured channel: only if both locks
 * are open. Returns a structured result; never throws on a no-op.
 * @param {{html:string, text:string}} rendered
 * @param {{confirmed?:boolean}} opts  confirmed must be explicitly true
 */
export async function deliver(rendered, opts = {}) {
  const plan = planDelivery();

  // Lock 1: global kill switch.
  if (config.dryRun) {
    return { sent: false, reason: "dry-run", plan };
  }
  // Lock 2: explicit confirmation (a human typed yes, or a configured run opted in).
  if (opts.confirmed !== true) {
    return { sent: false, reason: "not-confirmed", plan };
  }

  let result;
  if (plan.channel === "email") {
    result = await sendEmail({ subject: plan.subject, html: rendered.html, text: rendered.text });
  } else if (plan.channel === "telegram") {
    result = await sendTelegram({ text: rendered.text });
  } else {
    result = { sent: false, reason: "no-channel" };
  }

  return { ...result, plan };
}

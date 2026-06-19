// sources.js: load the three READ-ONLY sources: calendar, inbox, metrics.
//
// Every function here only READS. Nothing in this kit writes back to a calendar,
// replies to an email, or edits a spreadsheet. The data stays in your accounts;
// the kit just pulls a copy to summarize. In this starter, the sources are local
// files (and an optional public Google Sheet CSV URL for metrics); the README
// explains how to swap in live Google Calendar / Gmail / Sheets pulls without
// changing anything downstream.
import { readFileSync, existsSync } from "node:fs";
import { extname } from "node:path";

/** Read and parse a local JSON file, with a friendly error if missing. */
function readJson(path, label) {
  if (!existsSync(path)) {
    throw new Error(
      `${label} source not found at ${path}\n` +
        `→ Run "npm run setup" (it copies the samples), or set the path in .env.`,
    );
  }
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    throw new Error(`Could not parse ${label} JSON at ${path}: ${err.message}`);
  }
}

/**
 * Load this week's calendar events (read-only).
 * @returns {{timezone:string, events:Array<object>}}
 */
export function loadCalendar(path) {
  const json = readJson(path, "Calendar");
  const events = Array.isArray(json.events) ? json.events : [];
  return { timezone: json.timezone || "UTC", events };
}

/**
 * Load inbox threads (read-only). Returns all threads plus a convenience
 * `awaitingReply` slice for "the ball is in your court" items.
 * @returns {{threads:Array<object>, awaitingReply:Array<object>}}
 */
export function loadInbox(path) {
  const json = readJson(path, "Inbox");
  const threads = Array.isArray(json.threads) ? json.threads : [];
  const awaitingReply = threads.filter((t) => t && t.awaiting_reply === true);
  return { threads, awaitingReply };
}

/** Parse a minimal CSV (header row required). Handles quoted fields & commas. */
function parseCsv(text) {
  const rows = [];
  let field = "";
  let row = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  const nonEmpty = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (!nonEmpty.length) return [];
  const header = nonEmpty[0].map((h) => h.trim().toLowerCase());
  return nonEmpty.slice(1).map((r) => {
    const obj = {};
    header.forEach((h, idx) => (obj[h] = (r[idx] ?? "").trim()));
    return obj;
  });
}

/**
 * Load the metrics source (read-only). Accepts a local CSV path, or an https://
 * URL to a published Google Sheet CSV ("File → Share → Publish to web → CSV").
 * Returns an array of normalized rows: { metric, unit, this_week, last_week, target }.
 * @param {string} source path or URL
 * @returns {Promise<Array<object>>}
 */
export async function loadMetrics(source) {
  let text;
  if (/^https?:\/\//i.test(source)) {
    const res = await fetch(source);
    if (!res.ok) {
      throw new Error(`Could not fetch metrics from ${source} (HTTP ${res.status}).`);
    }
    text = await res.text();
  } else {
    if (!existsSync(source)) {
      throw new Error(
        `Metrics source not found at ${source}\n` +
          `→ Run "npm run setup" (it copies the sample), or set METRICS_SOURCE in .env.`,
      );
    }
    if (extname(source).toLowerCase() !== ".csv") {
      throw new Error(`Metrics source must be a .csv file or an https:// CSV URL. Got: ${source}`);
    }
    text = readFileSync(source, "utf8");
  }

  const rows = parseCsv(text);
  return rows
    .filter((r) => r.metric)
    .map((r) => ({
      metric: String(r.metric || "").trim(),
      unit: String(r.unit || "").trim(),
      this_week: r.this_week === "" || r.this_week === undefined ? null : Number(r.this_week),
      last_week: r.last_week === "" || r.last_week === undefined ? null : Number(r.last_week),
      target: r.target === "" || r.target === undefined ? null : Number(r.target),
    }));
}

/**
 * Load all three sources at once. This is the single read-only intake the rest
 * of the pipeline consumes.
 * @param {object} sources from config.sources
 */
export async function loadAllSources(sources) {
  const calendar = loadCalendar(sources.calendarPath);
  const inbox = loadInbox(sources.inboxPath);
  const metrics = await loadMetrics(sources.metricsSource);
  return { calendar, inbox, metrics };
}

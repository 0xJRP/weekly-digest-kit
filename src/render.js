// render.js: turn a structured digest into a clean one-page brief.
//
// We render two artifacts from the same digest object:
//   - a self-contained HTML page (no external assets) for email / archiving, and
//   - a plain-text version for Telegram, the terminal, and a text-only fallback.
// Nothing here sends anything; it only writes files to out/ and returns strings.
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { OUT_DIR } from "./config.js";

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}

/** YYYY-MM-DD for today (used in filenames and the header). */
function today() {
  return new Date().toISOString().slice(0, 10);
}

/** A short human title for the week, e.g. "Week of 2026-06-22". */
export function weekTitle(d = new Date()) {
  return `Week of ${d.toISOString().slice(0, 10)}`;
}

/**
 * Render the digest to a self-contained HTML string.
 * @param {object} digest structured digest
 * @param {object} meta { ownerName, businessName }
 */
export function renderHtml(digest, meta = {}) {
  const owner = meta.ownerName || "there";
  const biz = meta.businessName || "Your Business";

  const meetings = (digest.meetings || [])
    .map(
      (m) => `
      <tr>
        <td class="when">${esc(m.when)}</td>
        <td>
          <span class="t">${esc(m.title)}</span>
          ${m.why_it_matters ? `<span class="sub">${esc(m.why_it_matters)}</span>` : ""}
        </td>
      </tr>`,
    )
    .join("");

  const waiting = (digest.awaiting_reply || [])
    .map(
      (w) => `
      <li>
        <strong>${esc(w.who)}</strong>: ${esc(w.subject)}
        ${w.nudge ? `<span class="sub">${esc(w.nudge)}</span>` : ""}
      </li>`,
    )
    .join("");

  const numbers = (digest.top_numbers || [])
    .map(
      (n) => `
      <div class="kpi">
        <div class="kpi-label">${esc(n.label)}</div>
        <div class="kpi-value">${esc(n.value)}</div>
        <div class="kpi-change">${esc(n.change)}</div>
      </div>`,
    )
    .join("");

  const changed = (digest.what_changed || [])
    .map((c) => `<li>${esc(c)}</li>`)
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(weekTitle())}: ${esc(biz)}</title>
<style>
  :root { --ink:#1a1a1a; --muted:#6b7280; --line:#e3e6eb; --navy:#0a0e1c; --blue:#1d3a8a;
          --up:#15803d; --down:#b45309; --bg:#f5f6f8; }
  * { box-sizing: border-box; }
  body { font: 15px/1.55 -apple-system, "Segoe UI", Inter, Roboto, Arial, sans-serif;
         color: var(--ink); margin: 0; background:#fff; }
  .sheet { max-width: 760px; margin: 32px auto; padding: 40px; }
  header { border-bottom: 3px solid var(--navy); padding-bottom: 16px; }
  header h1 { margin:0; font-size: 22px; color: var(--navy); }
  header p { margin: 4px 0 0; color: var(--muted); font-size: 13px; }
  .headline { background:var(--bg); border:1px solid var(--line); border-radius:8px;
              padding: 14px 16px; margin: 20px 0 8px; font-size: 16px; }
  section { margin-top: 26px; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .6px; color: var(--muted);
       border-bottom: 1px solid var(--line); padding-bottom: 6px; margin: 0 0 10px; }
  table { width:100%; border-collapse: collapse; }
  td { padding: 8px 6px; border-bottom: 1px solid var(--line); vertical-align: top; }
  td.when { white-space: nowrap; color: var(--navy); font-weight: 600; width: 120px; }
  .t { display:block; }
  .sub { display:block; color: var(--muted); font-size: 13px; margin-top: 2px; }
  ul { margin: 0; padding-left: 18px; }
  ul li { margin: 6px 0; }
  .kpis { display:flex; flex-wrap: wrap; gap: 12px; }
  .kpi { flex: 1 1 150px; background:var(--bg); border:1px solid var(--line); border-radius:8px;
         padding: 12px 14px; }
  .kpi-label { font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing:.4px; }
  .kpi-value { font-size: 22px; font-weight: 800; color: var(--navy); margin: 4px 0; }
  .kpi-change { font-size: 12px; color: var(--muted); }
  footer { margin-top: 32px; padding-top: 14px; border-top:1px solid var(--line);
           font-size: 12px; color: var(--muted); }
  @media print { .sheet { margin: 0; padding: 24px; } }
</style>
</head>
<body>
  <div class="sheet">
    <header>
      <h1>Weekly brief for ${esc(owner)}</h1>
      <p>${esc(biz)} · ${esc(weekTitle())} · read-only digest</p>
    </header>

    ${digest.headline ? `<div class="headline">${esc(digest.headline)}</div>` : ""}

    <section>
      <h2>This week's meetings</h2>
      ${meetings ? `<table><tbody>${meetings}</tbody></table>` : `<p class="sub">No meetings on the calendar.</p>`}
    </section>

    <section>
      <h2>Awaiting your reply</h2>
      ${waiting ? `<ul>${waiting}</ul>` : `<p class="sub">Inbox is clear: nobody is waiting on you.</p>`}
    </section>

    <section>
      <h2>Top numbers</h2>
      ${numbers ? `<div class="kpis">${numbers}</div>` : `<p class="sub">No metrics available.</p>`}
    </section>

    <section>
      <h2>What changed</h2>
      ${changed ? `<ul>${changed}</ul>` : `<p class="sub">No notable changes this week.</p>`}
    </section>

    <footer>
      This brief is read-only. It summarizes sources in your own accounts and takes no action:
      no email was replied to, no meeting was booked, no number was changed. You decide what happens next.
    </footer>
  </div>
</body>
</html>`;
}

/** Render the digest to a plain-text brief (Telegram / terminal / fallback). */
export function renderText(digest, meta = {}) {
  const owner = meta.ownerName || "there";
  const biz = meta.businessName || "Your Business";
  const lines = [];
  lines.push(`WEEKLY BRIEF: ${biz}: ${weekTitle()}`);
  lines.push(`For: ${owner}`);
  if (digest.headline) {
    lines.push("");
    lines.push(digest.headline);
  }

  lines.push("");
  lines.push("THIS WEEK'S MEETINGS");
  if (digest.meetings?.length) {
    for (const m of digest.meetings) {
      lines.push(`  • ${m.when}: ${m.title}${m.why_it_matters ? ` (${m.why_it_matters})` : ""}`);
    }
  } else {
    lines.push("  (none)");
  }

  lines.push("");
  lines.push("AWAITING YOUR REPLY");
  if (digest.awaiting_reply?.length) {
    for (const w of digest.awaiting_reply) {
      lines.push(`  • ${w.who}: ${w.subject}${w.nudge ? `: ${w.nudge}` : ""}`);
    }
  } else {
    lines.push("  (inbox clear)");
  }

  lines.push("");
  lines.push("TOP NUMBERS");
  if (digest.top_numbers?.length) {
    for (const n of digest.top_numbers) {
      lines.push(`  • ${n.label}: ${n.value} (${n.change})`);
    }
  } else {
    lines.push("  (none)");
  }

  lines.push("");
  lines.push("WHAT CHANGED");
  if (digest.what_changed?.length) {
    for (const c of digest.what_changed) lines.push(`  - ${c}`);
  } else {
    lines.push("  (no notable changes)");
  }

  lines.push("");
  lines.push("Read-only brief. No action was taken on your behalf.");
  return lines.join("\n");
}

/** Render and write both artifacts to out/. Returns their paths + the text. */
export function writeDigest(digest, meta = {}) {
  mkdirSync(OUT_DIR, { recursive: true });
  const stamp = today();
  const htmlPath = resolve(OUT_DIR, `digest-${stamp}.html`);
  const textPath = resolve(OUT_DIR, `digest-${stamp}.txt`);
  const html = renderHtml(digest, meta);
  const text = renderText(digest, meta);
  writeFileSync(htmlPath, html, "utf8");
  writeFileSync(textPath, text, "utf8");
  return { htmlPath, textPath, html, text };
}

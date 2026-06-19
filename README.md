# weekly-digest-kit

**A one-page Monday-morning brief, written by Claude, delivered on a schedule. Read-only: it never touches anything.**

Every week the kit pulls three things you already have:

- **Your calendar**: this week's meetings.
- **Your inbox**: the threads where someone is waiting on *you*.
- **Your numbers**: a small metrics table (a CSV or a Google Sheet).

…and Claude turns them into a tight, scannable brief: this week's meetings, who is awaiting your reply, the top numbers, and a plain-English **"what changed"** vs last week. It lands in your email or Telegram every Monday at 8am: or whenever you schedule it.

The whole point: it is **entirely read-only**. It reads from sources you own and never replies to an email, books a meeting, edits a spreadsheet, or moves a dollar. It is a clean, honest scheduled-task pattern you can run yourself.

This is a real, runnable, MIT-licensed kit. No paywall, no neutered features.

---

## Quickstart

```bash
git clone https://github.com/0xJRP/weekly-digest-kit.git
cd weekly-digest-kit
npm install
npm run setup     # friendly wizard: Claude key + your sources + delivery channel
npm run dryrun    # builds the brief from the sample sources and DELIVERS NOTHING
```

`npm run dryrun` loads the three sample sources, calls Claude to synthesize the one-page brief, renders it to `out/` (HTML + plain text), and prints exactly what *would* be delivered: then delivers nothing. It is the safest way to see the whole pipeline end to end. (It needs `ANTHROPIC_API_KEY` set, since it actually calls Claude.)

When you're ready to run it for real, against your own sources and channel:

```bash
npm run digest          # build from your sources, confirm before delivering
```

Open the rendered brief in `out/` and print to PDF (Cmd/Ctrl-P → Save as PDF) if you want a PDF copy.

---

## What it does

```
   Read-only sources           Claude brain              Your brief
  ┌─────────────────┐   ───▶   ┌────────────────┐   ───▶  ┌──────────────────┐
  │ Calendar (week) │          │ one-page weekly│         │ meetings         │
  │ Inbox (waiting) │          │ brief, plain   │         │ awaiting reply   │
  │ Metrics (CSV/   │          │ English        │         │ top numbers      │
  │   Sheet)        │          │ "what changed" │         │ what changed     │
  └─────────────────┘          └────────────────┘         └──────────────────┘
   pulled, never written        synthesized, honest        email / Telegram / out/
                                                            on a weekly schedule
```

1. **Read-only intake.** The kit loads this week's meetings, the inbox threads awaiting your reply, and your metrics table. In this starter those are local files (`data/`); see [Going live](#going-live-real-calendar--inbox--sheet) to swap in real Google Calendar / Gmail / Sheets pulls. Nothing is ever written back.
2. **A brain.** Claude reads the three sources and synthesizes a structured one-page brief: meetings, who's waiting, top numbers, and a plain-English "what changed" vs last week. Built with the official Anthropic SDK and structured outputs, so the brief comes back as a typed object we render the same way every week.
3. **A clean brief.** Rendered to a self-contained HTML page (print-to-PDF friendly) and a plain-text version, both written to `out/`.
4. **Delivery on a schedule.** Email or Telegram, fired weekly by cron / Task Scheduler (recommended) or the built-in loop (`npm start`). Delivery is gated: see the safety model.

### The metrics source is yours

`data/metrics.csv` is a tiny table you own: one row per metric, with `this_week`, `last_week`, and `target` columns. Claude uses it to compute the "top numbers" and the "what changed" honestly: it never invents a figure. Point `METRICS_SOURCE` at a local CSV, or at a **published Google Sheet** (in the Sheet: *File → Share → Publish to web → CSV*, then paste the URL). Either way it stays in your account; the kit just reads it.

### Sources as MCP tools

The three sources are also exposed as an [MCP](https://modelcontextprotocol.io) server (`npm run mcp`, built on the official `@modelcontextprotocol/sdk`). It offers three **read-only** tools: `list_meetings`, `awaiting_reply`, `read_metrics`: so any MCP-aware client (Claude Desktop, an agent) can read your week without any ability to act on it.

---

## The safety model: read-only by design

This kit is **read-only and draft-first**. That is the whole point, and it is Rabbithole's trust differentiator.

- **It reads; it never acts.** The kit pulls copies of your calendar, inbox, and metrics to summarize them. It has no path that replies to an email, books or edits a meeting, writes to a spreadsheet, or labels/archives anything. The brain has no tools that can act.
- **Your data stays in your accounts.** Sources are read where they live. The only thing that ever leaves is the finished brief, delivered to *you*.
- **Two locks guard delivery.** The brief is delivered only when (1) `DRY_RUN=false` in your `.env` **and** (2) a delivery is confirmed: you type `yes` in the CLI, or a deliberately-configured scheduled run passes `--yes`. `DRY_RUN` defaults to `true` on a fresh checkout: a hard kill switch that makes every delivery path a no-op until you turn it off on purpose.
- **Money is never moved.** There is no payment code anywhere in this kit. It reports numbers; it does not touch a payment processor.

| Path | What guards it |
|---|---|
| Read calendar / inbox / metrics | Read-only; sources are never modified |
| Synthesize the brief (Claude call) | Local; produces text only |
| Render HTML / text | Local file write to `out/` |
| **Deliver via email / Telegram** | `DRY_RUN=false` **and** a confirmed/`--yes` delivery |
| Reply, book, edit a source | **Not implemented: by design** |
| Charge a card / take payment | **Not implemented: by design** |

CI / demos / a fresh checkout stay safe automatically: with `DRY_RUN=true` (the default), `npm run dryrun` runs the whole pipeline and provably delivers nothing.

---

## Configuration

Run `npm run setup`, or copy `.env.example` to `.env` and fill it in. Every value can also be supplied as a real environment variable, so `npm run dryrun` works non-interactively in CI or a cron job:

```bash
ANTHROPIC_API_KEY=sk-ant-... npm run dryrun
```

Key settings (see `.env.example` for all of them, with comments):

| Variable | What it's for |
|---|---|
| `ANTHROPIC_API_KEY` | Your Claude API key (from console.anthropic.com) |
| `ANTHROPIC_MODEL` | Defaults to `claude-opus-4-8`. For cheaper/faster runs, `claude-haiku-4-5` |
| `CALENDAR_PATH` / `INBOX_PATH` | Read-only calendar + inbox sources (JSON files to start) |
| `METRICS_SOURCE` | Metrics CSV path, or a published Google Sheet CSV URL |
| `OWNER_NAME` / `BUSINESS_NAME` | Shown in the brief header |
| `DELIVERY_CHANNEL` | `email`, `telegram`, or `none` (write to `out/` only) |
| `SMTP_*` / `DIGEST_TO` | Email creds + recipient (only for email delivery) |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | Telegram bot + chat (only for Telegram delivery) |
| `DRY_RUN` | Global kill switch. `true` (default) = nothing is delivered |

### Which model?

The default is `claude-opus-4-8`: the most capable Opus-tier model, great while you dial in the tone and length of your brief. Once you like the output, set `ANTHROPIC_MODEL=claude-haiku-4-5` for a cheaper, faster run. Summarizing a fixed set of sources into a structured brief is a clean task, so Haiku handles it well.

---

## Scheduling it (the whole point)

This is a scheduled task. There are two honest ways to run it on a cadence.

**Recommended: let the OS schedule it.** Use cron (macOS/Linux) or Task Scheduler (Windows) to invoke the one-shot command weekly. For example, Monday 8am:

```bash
# crontab -e
0 8 * * 1  cd /path/to/weekly-digest-kit && node src/cli.js digest --yes
```

`--yes` is the deliberate opt-in for an unattended run; it still requires `DRY_RUN=false` and a configured channel, so nothing is delivered by accident. The OS handles wake/sleep, restarts, and logging.

**Simple: the built-in loop.** On an always-on box, `npm start` fires the pipeline once and then every `DIGEST_INTERVAL_HOURS` (default 168 = weekly). Handy if you don't want to touch cron.

Either way, delivery stays behind the two locks.

---

## Going live: real calendar / inbox / Sheet

The kit ships with local-file sources so you can run it in 60 seconds. Swapping in live data does not change anything downstream: the rest of the pipeline only sees the normalized shape that `src/sources.js` returns. To go live:

- **Metrics → published Google Sheet.** Easiest first step: publish your metrics tab to the web as CSV and set `METRICS_SOURCE` to that URL. Done: no code change.
- **Calendar → Google Calendar / Outlook.** Replace `loadCalendar()` in `src/sources.js` with a read-only pull (Google Calendar API `events.list`, or an `.ics` export) that returns the same `{ timezone, events[] }` shape.
- **Inbox → Gmail / Outlook.** Replace `loadInbox()` with a read-only query for threads where the last message isn't from you (Gmail API `users.threads.list`), returning the same `{ threads[] }` shape with `awaiting_reply` set.

All three remain read-only: use read-only API scopes and the kit never asks for write access.

---

## How it's built

- **Runtime:** Node.js, ES modules.
- **Brain:** the official Anthropic SDK (`@anthropic-ai/sdk`) with structured outputs (`messages.parse` + `zodOutputFormat`) so the brief comes back as a typed object. Model defaults to `claude-opus-4-8`.
- **Tools:** the official MCP SDK (`@modelcontextprotocol/sdk`) exposes the three sources as read-only tools.
- **Delivery:** `nodemailer` for email; Telegram over `fetch` (no extra dependency). Both gated behind `DRY_RUN` + confirmation.

```
src/
  config.js        # loads .env (and real env vars) into typed config
  sources.js       # read-only loaders: calendar (JSON) + inbox (JSON) + metrics (CSV/Sheet)
  digest-engine.js # the Claude brain: synthesizes the structured one-page brief
  render.js        # digest object → clean printable HTML + plain text
  deliver.js       # the only delivery path; gated behind DRY_RUN + confirmation
  pipeline.js      # sources → brief → rendered (delivers nothing)
  cli.js           # dryrun / digest commands (confirm-before-deliver)
  setup.js         # the first-run wizard (writes .env, copies the sample sources)
  mcp-server.js    # MCP server exposing the three sources as read-only tools
  server.js        # the scheduled runner (built-in loop; prefer OS cron in prod)
data/
  calendar.sample.json    # sample week of meetings (you own a copy)
  inbox.sample.json       # sample inbox threads awaiting reply (you own a copy)
  metrics.sample.csv      # sample metrics table (you own a copy)
```

---

## DIY, or have us run it

You just got a complete, working weekly-brief bot for free. Run it yourself: that's the whole idea.

When you're ready for the production version, that's where we come in. **Rabbithole wires this to your real tools and runs it for you:** live Google Calendar / Gmail / Sheets (or your CRM and accounting) with read-only scopes, multi-person briefs, richer "what changed" analysis, and delivery tuned to how your team actually starts the week.

**You can run this yourself: or we'll build the production version for your whole team. → [rabbithole.consulting](https://rabbithole.consulting)**

---

## License

MIT © 2026 Rabbithole Consulting. See [LICENSE](./LICENSE). Use it, fork it, ship it.

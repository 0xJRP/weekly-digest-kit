// digest-engine.js: the Claude brain.
//
// Takes the three read-only sources (calendar, inbox, metrics) and asks Claude
// to synthesize a one-page weekly brief as a STRUCTURED object. We use the
// official Anthropic SDK with structured outputs (client.messages.parse +
// zodOutputFormat) so the brief comes back as a typed object we can render
// consistently, instead of free-form prose we would have to scrape.
//
// Model: defaults to claude-opus-4-8 (overridable via ANTHROPIC_MODEL).
// We deliberately do NOT pass temperature / top_p / top_k / thinking.budget_tokens
//: those are removed on claude-opus-4-8 and return HTTP 400.
//
// This brain is READ-ONLY: it reads the sources and produces text. It has no
// tools that can act, send, or write back to any account.
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { config } from "./config.js";

// The shape of the one-page brief. Each field is a small, renderable unit so the
// output is consistent week to week.
const MeetingSchema = z.object({
  when: z.string().describe("Human-friendly day + time, e.g. 'Mon 9:00 AM'."),
  title: z.string().describe("Meeting title."),
  why_it_matters: z
    .string()
    .describe("One short clause on why this meeting matters this week. May be empty."),
});

const WaitingSchema = z.object({
  who: z.string().describe("Person or company waiting on a reply."),
  subject: z.string().describe("Thread subject."),
  nudge: z
    .string()
    .describe("One short, plain clause on what they are waiting for / suggested next step."),
});

const NumberSchema = z.object({
  label: z.string().describe("Metric name, copied from the source."),
  value: z.string().describe("This week's value, formatted for a human (include unit/$ as given)."),
  change: z
    .string()
    .describe("Direction vs last week and vs target in plain words, e.g. 'up 50% w/w, above target'."),
});

const DigestSchema = z.object({
  headline: z
    .string()
    .describe("One sentence capturing the single most important thing about this week."),
  meetings: z.array(MeetingSchema).describe("This week's meetings worth noting, in time order."),
  awaiting_reply: z
    .array(WaitingSchema)
    .describe("Threads where the ball is in the owner's court. Most time-sensitive first."),
  top_numbers: z
    .array(NumberSchema)
    .describe("The handful of numbers that matter most this week."),
  what_changed: z
    .array(z.string())
    .describe(
      "Plain-English bullets on what moved this week vs last week (numbers, momentum, risks). Honest and specific.",
    ),
});

/** @typedef {z.infer<typeof DigestSchema>} Digest */

function buildSystemPrompt() {
  return [
    `You are a chief-of-staff writing a one-page Monday-morning brief for ${config.ownerName} at ${config.businessName}.`,
    "You are given three read-only snapshots: this week's CALENDAR, the INBOX threads awaiting a reply,",
    "and a METRICS table (this week vs last week vs target). Synthesize a tight, scannable weekly brief.",
    "",
    "GUIDELINES: follow exactly:",
    "1. Be concise and concrete. This is a busy owner skimming for 60 seconds. No filler, no hedging.",
    "2. Use ONLY the facts in the provided sources. Do NOT invent meetings, people, threads, or numbers.",
    "3. For `top_numbers`, pick the few that matter most and state the change vs last week AND vs target",
    "   in plain words. Compute direction honestly from the figures given.",
    "4. For `awaiting_reply`, lead with the most time-sensitive (overdue invoices, deals, board asks).",
    "5. `what_changed` is the value of the whole brief: 3-6 honest bullets on what actually moved and what",
    "   needs attention. Call out anything below target or trending the wrong way.",
    "6. You are read-only. You are summarizing, not acting. Never imply you have replied, booked, or sent",
    "   anything: this brief is delivered to the owner, who decides what to do.",
  ].join("\n");
}

function buildUserPrompt({ calendar, inbox, metrics }) {
  const cal = calendar.events
    .map(
      (e) =>
        `- ${e.start} to ${e.end}: ${e.title}` +
        (e.attendees?.length ? ` | with ${e.attendees.join(", ")}` : "") +
        (e.location ? ` | ${e.location}` : "") +
        (e.notes ? ` | note: ${e.notes}` : ""),
    )
    .join("\n");

  const waiting = inbox.awaitingReply
    .map(
      (t) =>
        `- ${t.subject} | from ${t.from} | last message ${t.last_message_at} | ${t.snippet}`,
    )
    .join("\n");

  const nums = metrics
    .map(
      (m) =>
        `- ${m.metric} (${m.unit || "n/a"}): this_week=${fmt(m.this_week)} last_week=${fmt(m.last_week)} target=${fmt(m.target)}`,
    )
    .join("\n");

  return [
    `CALENDAR (timezone ${calendar.timezone}):`,
    cal || "(no events)",
    "",
    "INBOX: threads awaiting your reply:",
    waiting || "(none: inbox is clear)",
    "",
    "METRICS (this week vs last week vs target):",
    nums || "(no metrics)",
    "",
    "Write the weekly brief now.",
  ].join("\n");
}

function fmt(v) {
  return v === null || v === undefined ? "n/a" : String(v);
}

/**
 * Ask Claude to synthesize the weekly brief from the read-only sources.
 * @param {{calendar:object, inbox:object, metrics:Array<object>}} sources
 * @returns {Promise<Digest>}
 */
export async function synthesizeDigest(sources) {
  if (!config.anthropicApiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Run `npm run setup` or add it to .env / your environment.",
    );
  }
  const client = new Anthropic({ apiKey: config.anthropicApiKey });

  const response = await client.messages.parse({
    model: config.model,
    max_tokens: 2000,
    system: buildSystemPrompt(),
    messages: [{ role: "user", content: buildUserPrompt(sources) }],
    output_config: { format: zodOutputFormat(DigestSchema, "weekly_digest") },
  });

  if (response.stop_reason === "refusal") {
    throw new Error("The model declined this request (stop_reason: refusal).");
  }
  const parsed = response.parsed_output;
  if (!parsed) {
    throw new Error("Could not parse a structured digest from the model response.");
  }
  return parsed;
}

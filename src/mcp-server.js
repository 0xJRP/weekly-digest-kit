#!/usr/bin/env node
// mcp-server.js: expose the three read-only sources as MCP tools.
//
// This is the official Model Context Protocol server (@modelcontextprotocol/sdk)
// that fronts the calendar, inbox, and metrics. Any MCP-aware client (Claude
// Desktop, an agent, the kit's own brain) can call these tools to read this
// week's meetings, the threads awaiting a reply, and the numbers: but every
// tool is strictly READ-ONLY. This server looks things up; it never sends,
// replies, books, edits, or moves money.
//
// Tools (all READ-ONLY):
//   list_meetings      this week's calendar events
//   awaiting_reply     inbox threads where the ball is in your court
//   read_metrics       the metrics table (this week vs last week vs target)
//
// Run standalone:  npm run mcp     (speaks MCP over stdio)
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { config } from "./config.js";
import { loadCalendar, loadInbox, loadMetrics } from "./sources.js";

function ok(text) {
  return { content: [{ type: "text", text }] };
}

async function main() {
  const server = new McpServer({
    name: "weekly-digest-sources",
    version: "1.0.0",
  });

  server.registerTool(
    "list_meetings",
    {
      title: "List this week's meetings",
      description:
        "Return this week's calendar events (title, time, attendees, notes). Read-only: never creates, edits, or responds to events.",
      inputSchema: {
        contains: z
          .string()
          .optional()
          .describe("Optional keyword to filter events by title/attendees/notes, e.g. 'Acme'."),
      },
    },
    async ({ contains }) => {
      const { timezone, events } = loadCalendar(config.sources.calendarPath);
      const q = (contains || "").toLowerCase();
      const matches = events.filter((e) => {
        if (!q) return true;
        const hay = `${e.title} ${(e.attendees || []).join(" ")} ${e.notes || ""}`.toLowerCase();
        return hay.includes(q);
      });
      if (!matches.length) return ok(`No matching meetings${contains ? ` for "${contains}"` : ""}.`);
      const lines = matches.map(
        (e) =>
          `${e.start} → ${e.end} | ${e.title}` +
          (e.attendees?.length ? ` | ${e.attendees.join(", ")}` : "") +
          (e.location ? ` | ${e.location}` : ""),
      );
      return ok(`Timezone: ${timezone}\n` + lines.join("\n"));
    },
  );

  server.registerTool(
    "awaiting_reply",
    {
      title: "Threads awaiting your reply",
      description:
        "Return inbox threads where the last message is from someone else and you have not replied. Read-only: never sends, replies, archives, or labels anything.",
      inputSchema: {},
    },
    async () => {
      const { awaitingReply } = loadInbox(config.sources.inboxPath);
      if (!awaitingReply.length) return ok("Inbox is clear: nobody is awaiting your reply.");
      const lines = awaitingReply.map(
        (t) => `${t.from} | ${t.subject} | last: ${t.last_message_at}\n    ${t.snippet}`,
      );
      return ok(lines.join("\n"));
    },
  );

  server.registerTool(
    "read_metrics",
    {
      title: "Read the metrics table",
      description:
        "Return the metrics (this week vs last week vs target) from the configured CSV or published Google Sheet. Read-only: never writes back to the source.",
      inputSchema: {
        metric: z.string().optional().describe("Optional exact metric name to fetch a single row."),
      },
    },
    async ({ metric }) => {
      const rows = await loadMetrics(config.sources.metricsSource);
      const filtered = metric
        ? rows.filter((r) => r.metric.toLowerCase() === metric.toLowerCase())
        : rows;
      if (!filtered.length) return ok(`No metrics${metric ? ` named "${metric}"` : ""} found.`);
      const lines = filtered.map(
        (r) =>
          `${r.metric} (${r.unit || "n/a"}): this_week=${r.this_week ?? "n/a"} last_week=${r.last_week ?? "n/a"} target=${r.target ?? "n/a"}`,
      );
      return ok(lines.join("\n"));
    },
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Note to stderr so stdout stays a clean MCP channel.
  console.error(
    `weekly-digest sources MCP server ready. 3 read-only tools (calendar / inbox / metrics).`,
  );
}

main().catch((err) => {
  console.error(`MCP server failed: ${err.message}`);
  process.exit(1);
});

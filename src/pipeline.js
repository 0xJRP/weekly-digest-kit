// pipeline.js: the full digest pipeline in one place, reused by the CLI,
// the scheduled runner, and the MCP server. It is entirely READ-ONLY and
// delivers NOTHING: it loads the three sources, asks Claude to synthesize the
// brief, and renders it to out/. Delivery (email / Telegram) is a separate,
// explicitly-gated step in deliver.js.
import { config } from "./config.js";
import { loadAllSources } from "./sources.js";
import { synthesizeDigest } from "./digest-engine.js";
import { writeDigest } from "./render.js";

/**
 * Run the read-only sources through the brain and produce a rendered brief.
 * @returns {Promise<{digest:object, htmlPath:string, textPath:string, html:string, text:string, sourceCounts:object}>}
 */
export async function runPipeline() {
  const sources = await loadAllSources(config.sources);
  const digest = await synthesizeDigest(sources);
  const meta = { ownerName: config.ownerName, businessName: config.businessName };
  const { htmlPath, textPath, html, text } = writeDigest(digest, meta);
  const sourceCounts = {
    events: sources.calendar.events.length,
    awaitingReply: sources.inbox.awaitingReply.length,
    metrics: sources.metrics.length,
  };
  return { digest, htmlPath, textPath, html, text, sourceCounts };
}

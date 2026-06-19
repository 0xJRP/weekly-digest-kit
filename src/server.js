#!/usr/bin/env node
// server.js: the scheduled runner.
//
// This kit's whole shape is "a thing that runs on a schedule." There are two
// honest ways to schedule it, and this file supports both:
//
//   1. RECOMMENDED: let the OS schedule it. Use cron (macOS/Linux) or Task
//      Scheduler (Windows) to invoke the one-shot digest command weekly:
//
//        0 8 * * 1  cd /path/to/weekly-digest-kit && node src/cli.js digest --yes
//
//      That runs Monday 8am, builds the brief, and delivers it (only if
//      DRY_RUN=false and a channel is configured). This is the robust pattern:
//      the OS handles wake/sleep, restarts, and logging.
//
//   2. SIMPLE built-in loop: `npm start` runs this process, which fires the
//      pipeline once on boot and then every DIGEST_INTERVAL_HOURS (default 168
//      = weekly). Handy on an always-on box where you don't want to touch cron.
//
// Either way, delivery stays gated behind DRY_RUN + the deliver.js locks, so a
// fresh checkout or a demo run delivers nothing.
import { config } from "./config.js";
import { runPipeline } from "./pipeline.js";
import { deliver, planDelivery } from "./deliver.js";

const intervalHours = Number(process.env.DIGEST_INTERVAL_HOURS) || 168; // weekly

async function runOnce() {
  const stamp = new Date().toISOString();
  console.log(`\n[${stamp}] Building weekly brief (read-only)...`);
  const result = await runPipeline();
  console.log(
    `  Read ${result.sourceCounts.events} events, ${result.sourceCounts.awaitingReply} awaiting reply, ${result.sourceCounts.metrics} metrics.`,
  );
  console.log(`  Brief written: ${result.htmlPath}`);

  const plan = planDelivery();
  // A scheduled run is an opted-in, unattended delivery: confirmed:true. It is
  // STILL gated by DRY_RUN inside deliver(), so nothing leaves unless you turned
  // the kill switch off on purpose.
  const res = await deliver(result, { confirmed: true });
  if (res.sent) {
    console.log(`  📨 Delivered via ${res.plan.channel} (id: ${res.id}).`);
  } else {
    console.log(`  Not delivered (${res.reason}). Channel: ${plan.channel}. Brief is in out/.`);
  }
}

async function main() {
  console.log("🐇 weekly-digest scheduled runner");
  console.log(`   DRY_RUN=${config.dryRun} · channel=${config.deliveryChannel} · every ${intervalHours}h`);
  if (config.dryRun) {
    console.log("   DRY_RUN is on: briefs are built and saved to out/, but nothing is delivered.");
  }
  console.log("   Tip: for production, prefer an OS cron entry over this loop (see comments in src/server.js).");
  console.log("   Ctrl-C to stop.\n");

  await runOnce().catch((e) => console.error(`  run failed: ${e.message}`));

  // Simple built-in interval. For real scheduling, use cron / Task Scheduler.
  setInterval(() => {
    runOnce().catch((e) => console.error(`  run failed: ${e.message}`));
  }, intervalHours * 60 * 60 * 1000);
}

main();

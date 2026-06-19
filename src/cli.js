#!/usr/bin/env node
// cli.js: command-line entry point.
//
//   weekly-digest dryrun    Run the full pipeline on the sample sources, build
//                           the brief, render it to out/, and DELIVER NOTHING.
//                           CI-safe and the best way to see the whole flow.
//   weekly-digest digest    Build the brief from your configured sources, then
//                           ask for explicit approval before delivering it on
//                           your channel. Nothing is delivered without "yes".
//                           (Add --yes for an unattended scheduled run; that
//                           still requires DRY_RUN=false: see the README.)
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { config } from "./config.js";
import { runPipeline } from "./pipeline.js";
import { deliver, planDelivery } from "./deliver.js";

function banner(line) {
  console.log("\n" + "─".repeat(64));
  console.log(line);
  console.log("─".repeat(64));
}

function printBrief({ text, htmlPath, textPath, sourceCounts }) {
  console.log(
    `\nRead ${sourceCounts.events} events, ${sourceCounts.awaitingReply} threads awaiting reply, ${sourceCounts.metrics} metrics.\n`,
  );
  console.log(text);
  console.log(`\n📄 Rendered brief: ${htmlPath}`);
  console.log(`   Plain text:    ${textPath}`);
  console.log("   (open the HTML in a browser; Cmd/Ctrl-P → Save as PDF for a PDF)");
}

async function cmdDryrun() {
  banner("DRY RUN: builds the weekly brief from the sample sources, delivers NOTHING");
  const result = await runPipeline();
  printBrief(result);

  const plan = planDelivery();
  banner("WHAT WOULD BE DELIVERED (nothing is delivered in a dry run)");
  console.log(`  Channel: ${plan.channel}`);
  console.log(`  To:      ${plan.to}`);
  console.log(`  From:    ${plan.from}`);
  console.log(`  Subject: ${plan.subject}`);
  console.log(
    `\n  DRY_RUN=${config.dryRun}  → nothing delivered, no source modified, no money moved.`,
  );

  banner("✅ Dry run complete. Brief created. Delivered nothing.");
}

async function cmdDigest(flags) {
  banner("WEEKLY BRIEF: read-only; you will approve before anything is delivered");
  const result = await runPipeline();
  printBrief(result);

  const plan = planDelivery();
  banner("REVIEW: this is what would be delivered");
  console.log(`  Channel: ${plan.channel}`);
  console.log(`  To:      ${plan.to}`);
  console.log(`  Subject: ${plan.subject}`);

  if (config.dryRun) {
    console.log(`\n  DRY_RUN is on (default). This is a hard kill switch: nothing can be delivered.`);
    console.log(`  To actually deliver, set DRY_RUN=false in .env on a machine where you mean it.`);
    banner("✅ Brief ready in out/. Delivered nothing (dry-run).");
    return;
  }
  if (plan.channel === "none") {
    console.log(`\n  No delivery channel configured (DELIVERY_CHANNEL=none).`);
    console.log(`  The brief is saved in out/. Set DELIVERY_CHANNEL=email or telegram to deliver it.`);
    banner("✅ Brief ready in out/. Delivered nothing (no channel).");
    return;
  }

  // DRY_RUN is off and a channel is set. Confirm-before-send, unless --yes is
  // passed for a deliberate unattended scheduled run.
  let confirmed = flags.yes;
  if (!confirmed) {
    const rl = createInterface({ input: stdin, output: stdout });
    const answer = (await rl.question(`\nDeliver this brief via ${plan.channel} to ${plan.to}? Type "yes": `)).trim();
    await rl.close();
    confirmed = answer.toLowerCase() === "yes";
  }

  if (!confirmed) {
    banner("✋ Not confirmed. Delivered nothing.");
    return;
  }

  const res = await deliver(result, { confirmed: true });
  if (res.sent) {
    banner(`📨 Delivered via ${res.plan.channel}. id: ${res.id}`);
  } else {
    banner(`✋ Not delivered (${res.reason}). The brief is saved at ${result.htmlPath}.`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const flags = { yes: args.includes("--yes") };
  try {
    switch (cmd) {
      case "dryrun":
        await cmdDryrun();
        break;
      case "digest":
        await cmdDigest(flags);
        break;
      default:
        console.log(
          [
            "weekly-digest-kit: a read-only weekly business brief, written by Claude.\n",
            "Usage:",
            "  npm run dryrun          Build the brief from the sample sources; deliver nothing (CI-safe)",
            "  npm run digest          Build from your sources; confirm before delivering",
            "  node src/cli.js digest --yes   Unattended deliver (still needs DRY_RUN=false): for cron",
            "",
            "Run `npm run setup` first to create your .env, sources, and delivery channel.",
          ].join("\n"),
        );
    }
  } catch (err) {
    console.error(`\n❌ ${err.message}`);
    process.exitCode = 1;
  }
}

main();

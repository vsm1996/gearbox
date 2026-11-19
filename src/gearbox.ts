import { check } from "./check.ts";
import { classify } from "./classifier.ts";
import { writePlan } from "./clutch.ts";
import { callGear, downshift, gear, renderHandoff } from "./gears.ts";
import { buildEntry, writeEntry, type LogEntry } from "./logbook.ts";
import type { Classification, Handoff, Leg, Shift, Spend } from "./types.ts";

const MAX_DOWNSHIFTS = 2;

const WORK_SYSTEM = [
  "You are one gear in a model router. You are handed a task as a goal, constraints, context and an expected output shape.",
  "Reply with the deliverable only, in the expected shape. Your reply is passed on as-is, so leave out preamble and commentary about the task.",
].join("\n\n");

const log = (line: string) => console.error(`  ${line}`);

/** For entry points: print the error without a stack trace and exit. */
export function die(error: unknown): never {
  console.error(`gearbox: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}

/** Work one handoff: run it, check it, downshift and retry on failure. */
async function drive(handoff: Handoff, classification: Classification, ledger: Spend[]): Promise<Leg> {
  let current = gear(classification.gear);
  const shifts: Shift[] = [];
  let prompt = renderHandoff(handoff);

  for (let attempt = 0; ; attempt++) {
    const { text, stopReason } = await callGear(current, {
      purpose: "work",
      system: WORK_SYSTEM,
      prompt,
      ledger,
    });
    const verdict = await check(handoff, text, stopReason, ledger);
    const leg = { goal: handoff.goal, classification, final_gear: current.name, shifts, output: text };
    if (verdict.pass) return { ...leg, passed: true };
    if (attempt === MAX_DOWNSHIFTS) {
      log(`check failed on ${current.name} gear, out of retries: ${verdict.reason}`);
      return { ...leg, passed: false };
    }

    const next = downshift(current);
    shifts.push({ from: current.name, to: next.name, reason: verdict.reason });
    log(`shift ${current.name} -> ${next.name}: ${verdict.reason}`);
    prompt = `${renderHandoff(handoff)}\n\n<previous_attempt>\nAn earlier attempt was rejected by the quality check. Reason: ${verdict.reason}\n\n${text}\n</previous_attempt>`;
    current = next;
  }
}

/** Run one task through the gearbox and write it to the logbook. */
export async function run(task: Handoff): Promise<{ entry: LogEntry; output: string }> {
  const ledger: Spend[] = [];
  const classification = await classify(task, ledger);
  log(`${classification.gear} gear (complexity ${classification.complexity}): ${classification.reason}`);

  const legs: Leg[] = [];
  if (classification.needs_planning) {
    const steps = await writePlan(task, ledger);
    log(`planned ${steps.length} steps`);
    for (const [i, step] of steps.entries()) {
      // Each step is routed on its own. Steps are not planned again.
      const routed = { ...(await classify(step, ledger)), needs_planning: false };
      log(`step ${i + 1}/${steps.length} -> ${routed.gear} gear: ${step.goal}`);
      const earlier = legs.map((l, n) => `Step ${n + 1} (${l.goal}):\n${l.output}`).join("\n\n");
      const context = [step.context, earlier && `Outputs of earlier steps:\n\n${earlier}`]
        .filter(Boolean)
        .join("\n\n");
      legs.push(await drive({ ...step, context }, routed, ledger));
    }
  } else {
    legs.push(await drive(task, classification, ledger));
  }

  const entry = buildEntry(task.goal, classification, legs, ledger);
  writeEntry(entry);
  const output = legs.length === 1 ? legs[0].output : legs.map((l) => `## ${l.goal}\n\n${l.output}`).join("\n\n");
  return { entry, output };
}

/** Classify only: no work, no plan, no logbook entry. Used by the demo's cheap mode. */
export async function route(task: Handoff) {
  const ledger: Spend[] = [];
  const classification = await classify(task, ledger);
  return { classification, cost_usd: ledger.reduce((n, s) => n + s.cost_usd, 0) };
}

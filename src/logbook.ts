import { appendFileSync } from "node:fs";
import type { Classification, Leg, Spend } from "./types.ts";

export const LOGBOOK = process.env.GEARBOX_LOG ?? "logbook.jsonl";

export interface LogEntry {
  ts: string;
  task: string;
  gear: string;
  reason: string;
  complexity: number;
  needs_planning: boolean;
  passed: boolean;
  /** Every shift in the run, including shifts inside planned steps. */
  shifts: { step: string; from: string; to: string; reason: string }[];
  /** One entry per planned step; empty when the task ran directly. */
  steps: { goal: string; gear: string; reason: string; final_gear: string; passed: boolean }[];
  tokens: { input: number; output: number };
  estimated_cost_usd: number;
  /** Tokens and cost per gear, overhead calls (classify, plan, check) included. */
  by_gear: Record<string, { calls: number; input: number; output: number; cost_usd: number }>;
}

export function buildEntry(
  task: string,
  classification: Classification,
  legs: Leg[],
  ledger: Spend[],
): LogEntry {
  const by_gear: LogEntry["by_gear"] = {};
  for (const s of ledger) {
    const g = (by_gear[s.gear] ??= { calls: 0, input: 0, output: 0, cost_usd: 0 });
    g.calls += 1;
    g.input += s.input_tokens;
    g.output += s.output_tokens;
    g.cost_usd += s.cost_usd;
  }
  const sum = (pick: (s: Spend) => number) => ledger.reduce((n, s) => n + pick(s), 0);

  return {
    ts: new Date().toISOString(),
    task,
    ...classification,
    passed: legs.every((l) => l.passed),
    shifts: legs.flatMap((l) => l.shifts.map((s) => ({ step: l.goal, ...s }))),
    steps: classification.needs_planning
      ? legs.map((l) => ({
          goal: l.goal,
          gear: l.classification.gear,
          reason: l.classification.reason,
          final_gear: l.final_gear,
          passed: l.passed,
        }))
      : [],
    tokens: { input: sum((s) => s.input_tokens), output: sum((s) => s.output_tokens) },
    estimated_cost_usd: Number(sum((s) => s.cost_usd).toFixed(6)),
    by_gear,
  };
}

export const writeEntry = (entry: LogEntry) =>
  appendFileSync(LOGBOOK, JSON.stringify(entry) + "\n");

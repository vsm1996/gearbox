import { z } from "zod";
import { callGearJson, highest, renderHandoff } from "./gears.ts";
import type { Handoff, Spend } from "./types.ts";

export interface Verdict {
  pass: boolean;
  reason: string;
}

const VerdictSchema = z.object({ pass: z.boolean(), reason: z.string() });

/** Free checks first; only spend a model call if the output survives them. */
function validate(handoff: Handoff, output: string, stopReason: string | null): Verdict | null {
  if (stopReason === "refusal") return { pass: false, reason: "the gear refused the task" };
  if (stopReason === "max_tokens") return { pass: false, reason: "output was cut off at max_tokens" };
  if (!output.trim()) return { pass: false, reason: "output was empty" };
  if (/\bjson\b/i.test(handoff.expected_output)) {
    try {
      JSON.parse(output.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch {
      return { pass: false, reason: "expected JSON but the output does not parse" };
    }
  }
  return null;
}

/** Check a gear's output against the handoff before shipping it. */
export async function check(
  handoff: Handoff,
  output: string,
  stopReason: string | null,
  ledger: Spend[],
): Promise<Verdict> {
  const failed = validate(handoff, output, stopReason);
  if (failed) return failed;

  const system = [
    "You are the quality check in a model router. Another model was handed a task; you decide whether its output can ship.",
    "Pass the output if it achieves the goal, respects every constraint, and matches the expected output shape. Fail it if it misses any of those, is incomplete, or contains an error a careful reader would catch.",
    "Judge the result, not the style: do not fail an output for choices the handoff left open.",
    "If you fail it, make `reason` one specific sentence the next model can act on.",
  ].join("\n\n");

  const prompt = `${renderHandoff(handoff)}\n\n<output_to_check>\n${output}\n</output_to_check>`;
  return callGearJson(
    highest(),
    { purpose: "check", system, prompt, ledger, maxTokens: 2000 },
    VerdictSchema,
  );
}

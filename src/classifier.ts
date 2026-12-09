import { readFileSync } from "node:fs";
import { z } from "zod";
import { callGearJson, gears, highest, readRootFile, renderHandoff } from "./gears.ts";
import type { Classification, Handoff, Spend } from "./types.ts";

const ClassificationSchema = z.object({
  gear: z.enum(gears.map((g) => g.name) as [string, ...string[]]),
  reason: z.string(),
  complexity: z.number().int().min(1).max(5),
  needs_planning: z.boolean(),
});

/**
 * A cheap first call on the highest gear: which gear should take this task?
 *
 * `rulesPath` points at a shifting-rules file to use instead of the one in
 * this package, for callers that route a different kind of work. Leave it out
 * to use `shifting-rules.md` from the project root, as before.
 */
export function classify(handoff: Handoff, ledger: Spend[], rulesPath?: string): Promise<Classification> {
  const rules = rulesPath ? readFileSync(rulesPath, "utf8") : readRootFile("shifting-rules.md");
  const gearList = gears
    .map((g) => `- ${g.name} (relative cost ${g.relative_cost}): ${g.good_at}`)
    .join("\n");

  const system = [
    "You are the gear selector in a model router. Different models are gears: low gear is the heaviest and most capable model, high gear is the lightest and cheapest.",
    "Read the task and choose which gear should do it. You are not doing the task yourself.",
    `The gears:\n${gearList}`,
    `The shifting rules to follow:\n\n${rules}`,
    "Keep `reason` to one short sentence a person can scan in a table.",
  ].join("\n\n");

  return callGearJson(
    highest(),
    { purpose: "classify", system, prompt: renderHandoff(handoff), ledger, maxTokens: 2000 },
    ClassificationSchema,
  );
}

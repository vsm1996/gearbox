import { z } from "zod";
import { callGearJson, lowest, renderHandoff } from "./gears.ts";
import type { Handoff, Spend } from "./types.ts";

const PlanSchema = z.object({
  steps: z.array(
    z.object({
      goal: z.string(),
      constraints: z.array(z.string()),
      context: z.string(),
      expected_output: z.string(),
    }),
  ),
});

/** The low gear breaks a task into steps. Each step is itself a handoff. */
export async function writePlan(handoff: Handoff, ledger: Spend[]): Promise<Handoff[]> {
  const system = [
    "You are the planner in a model router. Break the task into 2 to 6 steps that will each be handed to a separate model, possibly a much smaller one than you.",
    "Each step is a handoff with a goal, constraints, relevant context and an expected output shape. The model doing a step sees only that handoff plus the outputs of the earlier steps, so carry over every constraint and piece of context the step needs. Do not make it guess.",
    "Split along real seams: a step should produce one deliverable. Put the hard judgment in as few steps as possible so the rest can run on cheap models.",
    "Together, the step outputs in order should form the complete answer to the task.",
  ].join("\n\n");

  const plan = await callGearJson(
    lowest(),
    { purpose: "plan", system, prompt: renderHandoff(handoff), ledger },
    PlanSchema,
  );
  return plan.steps;
}

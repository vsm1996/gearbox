import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { readFileSync } from "node:fs";
import type { z } from "zod";
import type { Gear, Handoff, Spend } from "./types.ts";

/** Read a file from the project root (gears.json, shifting-rules.md). */
export const readRootFile = (name: string) =>
  readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

/** Ordered low (heavy) to high (light). */
export const gears: Gear[] = JSON.parse(readRootFile("gears.json")).gears;

export function gear(name: string): Gear {
  const found = gears.find((g) => g.name === name);
  if (!found) throw new Error(`No gear named "${name}" in gears.json`);
  return found;
}

export const lowest = () => gears[0];
export const highest = () => gears[gears.length - 1];

/** One gear heavier. At the lowest gear there is nowhere to go, so it stays. */
export const downshift = (g: Gear) => gears[Math.max(0, gears.indexOf(g) - 1)];

/** Render a handoff the same way for every gear. */
export const renderHandoff = (h: Handoff) =>
  [
    `<goal>\n${h.goal}\n</goal>`,
    `<constraints>\n${h.constraints.map((c) => `- ${c}`).join("\n") || "(none)"}\n</constraints>`,
    `<context>\n${h.context || "(none)"}\n</context>`,
    `<expected_output>\n${h.expected_output}\n</expected_output>`,
  ].join("\n\n");

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment

interface Call {
  purpose: Spend["purpose"];
  system: string;
  prompt: string;
  ledger: Spend[];
  maxTokens?: number;
}

/** Run one prompt on one gear. Returns the text and why the model stopped. */
export async function callGear(g: Gear, call: Call, schema?: z.ZodType) {
  const response = await client.beta.messages.create({
    model: g.model,
    max_tokens: call.maxTokens ?? 16000,
    system: call.system,
    messages: [{ role: "user", content: call.prompt }],
    ...(g.ratio.thinking ? { thinking: g.ratio.thinking as Anthropic.Beta.BetaThinkingConfigParam } : {}),
    output_config: {
      ...(g.ratio.effort ? { effort: g.ratio.effort } : {}),
      ...(schema ? { format: zodOutputFormat(schema) } : {}),
    },
    ...(g.fallbacks ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: g.fallbacks } : {}),
  });

  const { input_tokens, output_tokens } = response.usage;
  call.ledger.push({
    gear: g.name,
    purpose: call.purpose,
    input_tokens,
    output_tokens,
    cost_usd: (input_tokens * g.price_per_mtok.input + output_tokens * g.price_per_mtok.output) / 1e6,
  });

  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return { text, stopReason: response.stop_reason };
}

/** Run a prompt that must answer in JSON matching `schema`. */
export async function callGearJson<T>(g: Gear, call: Call, schema: z.ZodType<T>): Promise<T> {
  const { text, stopReason } = await callGear(g, call, schema);
  if (stopReason !== "end_turn") {
    throw new Error(`${call.purpose} call on ${g.name} gear stopped early (${stopReason})`);
  }
  return schema.parse(JSON.parse(text));
}

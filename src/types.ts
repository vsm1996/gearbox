/** One entry in gears.json. */
export interface Gear {
  name: string;
  model: string;
  relative_cost: number;
  price_per_mtok: { input: number; output: number };
  good_at: string;
  /** "Gear ratio": how hard this gear works. `thinking` is passed to the API as-is. */
  ratio: { effort?: "low" | "medium" | "high" | "xhigh" | "max"; thinking?: unknown };
  /** Server-side refusal fallback (see README). Omit to turn off. */
  fallbacks?: "default" | { model: string }[];
}

/** The clutch. Every gear receives a task in exactly this shape. */
export interface Handoff {
  goal: string;
  constraints: string[];
  context: string;
  expected_output: string;
}

export interface Classification {
  gear: string;
  reason: string;
  complexity: number;
  needs_planning: boolean;
}

export interface Shift {
  from: string;
  to: string;
  reason: string;
}

/** One API call's spend. Every call in a run lands in the run's ledger. */
export interface Spend {
  gear: string;
  purpose: "classify" | "plan" | "work" | "check";
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
}

/** The result of driving one handoff through work + check + downshifts. */
export interface Leg {
  goal: string;
  classification: Classification;
  final_gear: string;
  shifts: Shift[];
  passed: boolean;
  output: string;
}

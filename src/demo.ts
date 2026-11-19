import { die, route, run } from "./gearbox.ts";
import { LOGBOOK } from "./logbook.ts";
import type { Handoff } from "./types.ts";

const CODE = `function calc(a, b, c) {
  const x = a * b;
  const y = x * c;
  return x + y;
}
// called as calc(unitPrice, quantity, taxRate)`;

const PARAGRAPH = `The city council voted 6-3 on Tuesday to convert two downtown traffic lanes into protected bike lanes, ending a debate that had run for most of the year. Supporters pointed to a 40% rise in cycling injuries since 2021, while shop owners along the corridor warned that losing 85 parking spaces would hurt trade. The plan includes a twelve-month review, after which the council can reverse the change if retail vacancy rises above 10%.`;

const TASKS: Handoff[] = [
  {
    goal: "Rename the variables in this function so their names say what they hold.",
    constraints: ["Do not change behaviour.", "Keep the function name."],
    context: CODE,
    expected_output: "The full function as JavaScript code, nothing else.",
  },
  {
    goal: "Summarize this paragraph.",
    constraints: ["Keep every number that matters to the decision."],
    context: PARAGRAPH,
    expected_output: "Two sentences of plain prose.",
  },
  {
    goal: "Design a naming scheme for design tokens (color, spacing, typography) in a component library that supports light and dark themes.",
    constraints: ["Names must work as CSS custom properties.", "Components must not reference raw values directly."],
    context: "The library has about 40 components. Today the tokens are ad hoc names such as --blue-2 and --pad-lg.",
    expected_output: "The naming pattern, the token tiers with 3 examples each, and a short rationale.",
  },
  {
    goal: "Plan and write up a migration of a 200-file JavaScript codebase to TypeScript.",
    constraints: ["The app must stay shippable after every stage.", "The team is four engineers who have not used TypeScript before."],
    context: "Node 22 backend with Express, Jest tests at about 60% coverage, built and deployed by GitHub Actions.",
    expected_output: "Three deliverables: a staged migration plan, a starter tsconfig.json, and a one-page checklist for converting a single file.",
  },
  {
    goal: "Fix the typo in this sentence.",
    constraints: ["Change nothing else."],
    context: "Please recieve the attached invoice by Friday.",
    expected_output: "The corrected sentence only.",
  },
  {
    goal: "Write an outline for a short essay arguing that cities should plant more street trees.",
    constraints: ["About 800 words when written up.", "For a general audience."],
    context: "",
    expected_output: "A thesis sentence, then 4 to 5 sections, each with a heading and 2 bullet points.",
  },
];

function printTable(rows: Record<string, string>[]) {
  const columns = Object.keys(rows[0]);
  const width = (c: string) => Math.max(c.length, ...rows.map((r) => r[c].length));
  const line = (cells: string[]) => cells.map((cell, i) => cell.padEnd(width(columns[i]))).join("  ");
  console.log(line(columns));
  console.log(line(columns.map((c) => "-".repeat(width(c)))));
  for (const row of rows) console.log(line(columns.map((c) => row[c])));
}

const clip = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1) + "…" : text);
const classifyOnly = process.argv.includes("--classify-only");
const rows: Record<string, string>[] = [];
let total = 0;

for (const task of TASKS) {
  console.error(`\n${task.goal}`);
  if (classifyOnly) {
    const { classification: c, cost_usd } = await route(task).catch(die);
    total += cost_usd;
    rows.push({
      task: clip(task.goal, 44),
      gear: c.gear,
      cx: String(c.complexity),
      plan: c.needs_planning ? "yes" : "no",
      why: c.reason,
    });
  } else {
    const { entry: e } = await run(task).catch(die);
    total += e.estimated_cost_usd;
    rows.push({
      task: clip(task.goal, 44),
      gear: e.gear,
      cx: String(e.complexity),
      plan: e.needs_planning ? `${e.steps.length} steps` : "no",
      shifts: e.shifts.map((s) => `${s.from}>${s.to}`).join(" ") || "-",
      check: e.passed ? "pass" : "FAIL",
      cost: `$${e.estimated_cost_usd.toFixed(4)}`,
      why: e.reason,
    });
  }
}

console.log();
printTable(rows);
console.log(`\nEstimated total: $${total.toFixed(4)}${classifyOnly ? " (classification only)" : `. Full runs logged to ${LOGBOOK}`}`);

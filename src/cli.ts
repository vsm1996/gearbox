import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { die, run } from "./gearbox.ts";
import { LOGBOOK } from "./logbook.ts";

const USAGE = `Usage: npm run gearbox -- "<task>" [options]

  --file <path>         file to include as context (repeatable)
  --constraint <text>   a constraint the result must respect (repeatable)
  --expect <text>       the expected output shape (default: a direct, complete answer)`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    file: { type: "string", multiple: true, default: [] },
    constraint: { type: "string", multiple: true, default: [] },
    expect: { type: "string", default: "A direct, complete answer to the goal." },
  },
});

if (positionals.length === 0) {
  console.error(USAGE);
  process.exit(1);
}

const { entry, output } = await run({
  goal: positionals.join(" "),
  constraints: values.constraint,
  context: values.file.map((f) => `File ${f}:\n${readFileSync(f, "utf8")}`).join("\n\n"),
  expected_output: values.expect,
}).catch(die);

console.log(output);
console.error(
  `\n${entry.passed ? "passed" : "FAILED"} check | ${entry.shifts.length} shift(s) | ` +
    `${entry.tokens.input} in / ${entry.tokens.output} out | ~$${entry.estimated_cost_usd.toFixed(4)} | logged to ${LOGBOOK}`,
);

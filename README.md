# gearbox

A prototype model router for Claude. Models are gears: **low gear** is the
heavy, capable model; **high gear** is the fast, cheap one. The gearbox picks a
gear per task, hands the task over in one fixed shape, checks the result, and
downshifts to a heavier gear when the check fails.

An experiment, not production.

## Run it

```bash
npm install
export ANTHROPIC_API_KEY=sk-ant-...

npm run demo                      # 6 sample tasks, full runs, prints the table
npm run demo -- --classify-only   # same table, classification calls only (very cheap)

npm run gearbox -- "Fix the typo: recieve" --expect "The corrected word only."
npm run gearbox -- "Rename the variables so they say what they hold" \
  --file src/thing.js --constraint "Do not change behaviour" --expect "The full file"
```

The result goes to stdout; routing decisions and shifts go to stderr; every run
is appended to `logbook.jsonl` (override with `GEARBOX_LOG`).

## How a task moves

1. **Classify** (`src/classifier.ts`). A call on the highest gear reads the task
   and `shifting-rules.md` and returns
   `{ gear, reason, complexity, needs_planning }`.
2. **Clutch** (`src/clutch.ts`). If `needs_planning`, the low gear writes a plan
   as a list of steps. Each step is classified and run on its own, and receives
   the outputs of the steps before it.
3. **Work** (`src/gearbox.ts`). The chosen gear does the task.
4. **Check** (`src/check.ts`). Free validators first (refused, cut off, empty,
   JSON that does not parse), then a call on the highest gear that judges the
   output against the handoff. On failure the gearbox downshifts one gear and
   retries with the failure reason attached, up to 2 times. At the lowest gear
   it retries in place.
5. **Logbook** (`src/logbook.ts`). One JSON line per run: task, gear, reason,
   shifts, per-step routing, tokens and estimated cost, in total and per gear.

Every gear receives the same **handoff** shape (`src/types.ts`):

```ts
{ goal: string; constraints: string[]; context: string; expected_output: string }
```

## Tuning

- **`shifting-rules.md`** is plain language and is given to the classifier
  word for word. Edit it to change routing; no code changes.
  A caller that routes a different kind of work can pass its own rules file:
  `classify(handoff, ledger, "/path/to/rules.md")`. Without the third
  argument the file above is used.
- **`gears.json`** lists the gears, ordered low to high. Per gear:

  | Field | Meaning |
  |---|---|
  | `model` | API model ID |
  | `relative_cost` | Shown to the classifier so it can weigh cost |
  | `price_per_mtok` | USD per million input/output tokens, for the cost estimate |
  | `good_at` | Shown to the classifier |
  | `ratio.effort` | The gear ratio: `low`, `medium`, `high`, `xhigh` or `max` |
  | `ratio.thinking` | Optional, passed to the API as-is (see below) |
  | `fallbacks` | Optional server-side refusal fallback |

### Models (checked against Anthropic's docs on 2026-11-19)

| Gear | Model ID | Price in / out per MTok | Effort set here |
|---|---|---|---|
| low | `claude-fable-5-2` | $8 / $40 | `high` |
| mid | `claude-sonnet-5-5` | $2 / $10 | `medium` |
| high | `claude-haiku-5-5` | $0.10 / $0.50 | `low` |

Source: <https://platform.claude.com/docs/en/about-claude/models/overview>

### Gear ratio: effort and thinking

All three models take the `effort` setting, and all three use adaptive
thinking, where the model decides how much to think and `effort` steers it.
The old fixed thinking budget (`budget_tokens`) is rejected by these models, so
`effort` is the real dial. `ratio.thinking` is there for the few options that
remain:

- `{"type": "adaptive", "display": "summarized"}` on any gear.
- `{"type": "between_tools"}` on Sonnet 5.5, or `{"type": "disabled"}` on
  Haiku 5.5 (effort `high` or below), to turn up-front thinking off.
- Fable 5.2 always thinks; leave `thinking` unset there.

## Things to know

- **Refusal fallback.** Fable 5.2 can decline a request with
  `stop_reason: "refusal"`. The low gear sets `"fallbacks": "default"`, which
  lets the API re-run a declined request on another model inside the same
  call (beta `server-side-fallback-2026-07-01`). Remove the field to turn it
  off. A fallback run is billed at the fallback model's rates, so the cost
  estimate is off for those calls.
- **Fable 5.2 needs 30-day data retention.** Organizations on zero data
  retention get a 400. Swap the low gear to `claude-opus-5-5` ($4 / $20) if
  that applies to you.
- **Cost is an estimate**: tokens times the base price in `gears.json`.
  Thinking tokens are counted as output. Classify, plan and check calls are
  included.
- **The check is a cheap model's opinion.** It catches wrong shape and obvious
  misses; it will not catch a subtle error in low-gear work.
- Planned tasks return the step outputs joined under headings; there is no
  final assembly pass.

## Files

```
gears.json          the gears
shifting-rules.md   routing rules for the classifier
src/types.ts        Gear, Handoff, Classification, log shapes
src/gears.ts        loads gears, makes the API call, tracks spend
src/classifier.ts   picks a gear
src/clutch.ts       low gear writes a plan of handoffs
src/check.ts        validators + model check
src/gearbox.ts      classify -> (plan) -> work -> check -> downshift
src/logbook.ts      JSONL log
src/cli.ts          command line
src/demo.ts         6 sample tasks and the table
```

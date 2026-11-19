# Shifting rules

These rules are given to the classifier word for word. Edit them freely; no
code changes needed.

## Picking a gear

- Pick the **highest (cheapest) gear that will reliably do the job**. A failed
  check costs a retry, so when torn between two gears, pick the lower one.
- **high** gear: the task is mechanical and the answer is easy to verify.
  Fixing a typo, renaming things, reformatting, classifying, extracting,
  summarizing a short passage.
- **mid** gear: the task needs real writing or coding skill but the ask is
  clear. Implementing a specified change, drafting an outline or a short
  document, summarizing something long or subtle.
- **low** gear: the task is ambiguous, has competing constraints, or asks for a
  design or a decision that other work will build on. Naming schemes,
  architecture, migration plans, anything with "design", "plan" or "decide" at
  its heart.

## Complexity (1-5)

1. One obvious mechanical step.
2. A few simple steps, no judgment.
3. Needs skill, but the path is clear.
4. Needs trade-offs or domain judgment.
5. Open-ended, many moving parts, or high cost of being wrong.

Complexity 1-2 usually means high gear, 3 mid gear, 4-5 low gear.

## When to plan

Set `needs_planning` to true only when the task has **several distinct
deliverables or stages** that could each be done separately (a migration, a
multi-part build). A single design question does not need planning, even if it
is hard: send it straight to low gear.

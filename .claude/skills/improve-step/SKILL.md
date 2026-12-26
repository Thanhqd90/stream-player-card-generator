---
name: improve-step
description: Make one small, verified improvement to the player card generator from its backlog, have it reviewed, and commit it to the auto-improve branch. Use for unattended runs via "/loop /improve-step", or once by hand.
---

# One improvement cycle

Work for a tournament stream operator on event day: a spreadsheet of about 100
players, a folder of photos, and design assets that are imperfect and whose exact
dimensions nobody knows. Prefer what saves them time or prevents lost work over
tidier code.

## Limits

- One backlog item per cycle, and at most 6 cycles per run.
- Stay on the `auto-improve` branch. Never push, merge, open a PR, deploy, or
  change `master`.
- No new dependencies, and no upgrades except those a backlog item names.
- Items marked `[ask]` wait for the user. Skip them.
- Never discard work this cycle did not create.
- Never make a check pass by weakening it. Update the simulation only when the
  interface or storage it drives really changed, and log why.
- You cannot read the plan's remaining usage. The cycle cap and the spacing are
  the budget. Do not spawn agents other than the one reviewer, and read only the
  files the item needs.

## Steps

1. **Start.** Run `git status --short` and `git branch --show-current`. If the
   branch is wrong or there are uncommitted changes, stop the run and report it.
   Read `.claude/improve/BACKLOG.md` and the latest run in `.claude/improve/LOG.md`.
   If the latest run is marked ended, or there is none, add a
   `## Run <date>` heading. If it already has 6 cycles, go to "End the run".
2. **Pick** the first open item without `[ask]`. If it is too big for one cycle,
   split it in the backlog and take the first part.
3. **Reproduce** it with a failing vitest test, or with a failing goal in the
   simulation. If it cannot be reproduced, mark it `[not reproduced]` with what
   you tried, and pick the next one.
4. **Fix** it with the smallest change that solves the operator's problem. Before
   writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/`.
   Saved events must still load: keep migrations backward compatible.
5. **Verify.** Run `npm run check`, then `npm run sim` (it uses the build that the
   check made, so do not run them at the same time). The target must now pass and
   no goal that passed before may fail.
6. **Review.** Invoke the `review-step` skill, with the item and what you changed
   as its argument. If it asks for changes, fix them, repeat step 5, and review
   once more.
7. **Finish.**
   - Approved: tick the item, add the log entry, lower `LINT_BASELINE` if lint
     errors went down, and commit everything as one local commit.
   - Still not approved, or the checks still fail after two attempts: save the
     work with `git diff --binary HEAD > .claude/improve/parked-<item>.patch`
     (run `git add -N` on new files first), restore only the files this cycle
     touched, mark the item `[parked]` with the reason, and commit the notes
     and the patch.
   - Add useful follow-ups from the review to the backlog.

Log entry, a few lines: cycle number and time, item, what the operator notices,
simulation score before and after, review verdict, anything the user must decide.

## Continue or end

When running under `/loop`, schedule the next cycle 2700 seconds later. This
spreads the work out instead of using the plan allowance in one burst.

**End the run** when 6 cycles are done, no eligible items are left, two cycles in
a row were parked, the tree is unexpectedly dirty, or a usage limit warning or
error appears. Mark the run as ended in the log with a short summary for the user,
commit the log if the tree is otherwise clean, and stop the loop with
`ScheduleWakeup` `stop: true`.

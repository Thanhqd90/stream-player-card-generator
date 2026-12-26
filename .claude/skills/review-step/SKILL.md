---
name: review-step
description: Independently review the uncommitted changes in the player card generator, from the viewpoint of a tournament stream operator, and return a verdict with feedback. Used by improve-step, or run it by hand before a commit.
context: fork
agent: general-purpose
background: false
model: sonnet
effort: medium
---

# Review the uncommitted change

What the author says was changed: $ARGUMENTS

You did not write this change. Check the claim against the code. Do not edit
files, commit, or start other agents.

1. Read `git status --short`, `git diff HEAD`, and every new untracked file. Read
   surrounding code only where you need it to judge the change.
2. Look for, in this order:
   - **Lost work:** can the operator lose players, photos or a template? Do events
     saved by earlier versions still load? What happens when saving fails?
   - **Wrong output:** do the preview, single PNG and ZIP still agree?
   - **Event-day reality:** 100 players, odd headers, duplicate or strange handles,
     missing photos, art of any size or ratio. Is each problem reported in words
     that tell the operator what to do?
   - **Bugs** in the changed code, including stale state and undo.
   - **Honest checks:** was any test, simulation goal or lint baseline loosened?
     Would the new test fail without the fix?
   - **Scope:** unrelated edits, new dependencies, needless complexity.
3. Read `.sim/result.json` for the latest simulation result. Rerun a check only if
   you doubt a result.

Report only problems you can tie to a concrete situation. Style preferences are not
findings. Reply in this form:

```
VERDICT: APPROVE | CHANGES
MUST FIX: file:line, the situation, what goes wrong (or "none")
FOLLOW-UPS: at most 3 ideas for the backlog, most useful to the operator first (or "none")
```

Use CHANGES only when there is at least one MUST FIX.

---
name: runbooks-prove
description: "Use when the user requests runbooks prove explicitly. Run one ui runbook in full and record a proof of each pass (a video, headless by default or in a visible window, or a GIF in Claude in Chrome) for the PR's reviewers, with the run's report"
---

# runbooks-prove

Read [runtime setup](../../skills/runbooks/references/runtime.md) first. Resolve `RUNBOOKS_PLUGIN_ROOT` as the real directory two levels above this file's directory and set `RUNBOOKS_RUNTIME` to `codex`.

Follow the [shared procedure](../../commands/prove.md) with the arguments from the user's message. Its `/runbooks:prove` spelling names this same operation. Preserve arguments and authorization; do not treat `$ARGUMENTS` as a literal value or start a second agent just to invoke the procedure.

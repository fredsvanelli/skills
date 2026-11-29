---
description: Run one ui runbook in full and record a proof of each pass (a video, headless by default or in a visible window, or a GIF in Claude in Chrome) for the PR's reviewers, with the run's report
argument-hint: "<id> [--mode headless|headed|chrome] [--model <model>]"
disable-model-invocation: true
---

# Prove a runbook

Before following this procedure, read [runtime setup](../skills/runbooks/references/runtime.md). Resolve the plugin root from this file's real location and use the active host's tools and argument handling. Do this also when this entry is invoked directly.

Arguments: `$ARGUMENTS`

## Parameters

| Parameter | Use |
|---|---|
| `<id>` | exactly one runbook id, of a `ui` runbook |
| `--mode m` | how the proof is recorded: `headless` (a temporary Playwright script in a headless browser records a `.webm` video of each pass), `headed` (the same script in a visible window, to watch it live) or `chrome` (the agent through Claude in Chrome records a `.gif` of each pass). Without it, the mode is `headless`, and the command asks nothing. In `prove`, `headless` and `headed` both mean the generated script, unlike `run`, where they mean the Playwright MCP server |
| `--model m` | force the model of the sub-agent this command launches: `inline` (the main session runs it), `haiku`, `sonnet`, `opus` or `fable` on Claude; `inherit` or an available model ID on Codex |

A prove is a full run: it writes the run report and `last_run`, and moves `status`, as `/runbooks:run` does. A proof shows one whole flow, so `prove` takes none of `run`'s other parameters (`--steps`, `--role`, `--case`, `--merge`, `--record`, `--waive`, `--import`, `--capability`, `--affected`) and no second id. When the arguments carry one, say so, offer `/runbooks:run` for it, and stop.

Examples: `/runbooks:prove billing.issue-invoice`, `/runbooks:prove billing.issue-invoice --mode headed`, `/runbooks:prove clients.edit-client --mode chrome`.

This file only dispatches. The procedure is in `${RUNBOOKS_PLUGIN_ROOT}/skills/runbooks/instructions/prove.md`. Dispatching follows `${RUNBOOKS_PLUGIN_ROOT}/skills/runbooks/references/agents.md`: read it before step 5. It covers the model, the brief, the report, questions, calls, commits and a model that cannot launch.

## Dispatch

1. Run `git status --porcelain` now and keep the list for the commit step.
2. Load the runbook: `node "${RUNBOOKS_PLUGIN_ROOT}/scripts/runbooks.mjs" list --json`, and take the entry whose `id` is `<id>`. Stop with the reason when it cannot be proved:
   - no runbook has that id;
   - it is an `api` runbook (`surface` is `api`): it has no screen to record. Point to `/runbooks:run <id>`;
   - it is a `placeholder`: it has no steps. Offer `/runbooks:create --from placeholder <id>`;
   - it is `deprecated`, or invalid (its `problems` list is not empty).
3. Choose the mode. A mode is available when:
   - `headless` and `headed`: the project's manifest has `playwright` or `@playwright/test` (as for `script`), and `node --version` is 20.12 or newer. `headed` opens a visible browser window, so the person running it can watch live; `headless` opens none;
   - `chrome`: the `mcp__claude-in-chrome__*` tools, or a tool that enables them, are in this session. Codex has no Claude in Chrome, so on Codex only `headless` and `headed` are offered.

   With `--mode`, check that mode is available, and stop with the reason when it is not. Without it, the mode is `headless`, and the command asks nothing. When Playwright is missing or Node is older than 20.12, stop and say why, and name `--mode chrome` when it is available.

   Then check that Git ignores the proofs' folder: `git check-ignore -q <paths.evidence>/`, with `paths.evidence` from the config. The trailing slash lets a folder pattern such as `/evidence/` match before the folder exists. Exit 0 means it is ignored. On any other exit, stop, and name the line to add to `.gitignore` (`<paths.evidence>/`). `prove` never edits `.gitignore` itself.
4. Resolve the model:

   ```
   node "${RUNBOOKS_PLUGIN_ROOT}/scripts/runbooks.mjs" model --runtime "${RUNBOOKS_RUNTIME}" prove --mode <m> [--model <x>] --json
   ```

   The output is `{ model, row, forced }`.
5. Give the runbook the run id `<YYYY-MM-DD-HHMM>-<id>`. When the model is `inline`, follow the instructions file in the main session. Otherwise launch a sub-agent by `agents.md`, with the runbook id, the mode and the run id in the brief, and `Forced model: yes` when `forced` is true. Relay each `status: question` and `status: call` report by `agents.md` until the sub-agent reports `done`, `blocked` or `failed`.

   When the report is `blocked` because the browser failed to launch (no display: SSH, CI, a cloud sandbox), that is only in `headed`: `headless` needs no display. Show the error and say why. When `chrome` is available, ask with `AskUserQuestion` whether to prove in `chrome` instead or stop; on `chrome`, go back to step 4 with a new run id. When `chrome` is not available (always on Codex), stop. Never switch from `headed` to `headless` without the user's answer. A `blocked` launch error in `headless` is shown as is, with the error, and the command stops with no `chrome` question: it is a real error, not a missing display.
6. Show the results, commit and close as steps 7, 8 and 9 of `${RUNBOOKS_PLUGIN_ROOT}/commands/run.md` do, for this one runbook: the results table and failures, the commit of the frontmatter, and the close. Leave out the offer of `/runbooks:prove`: this run is that proof. Then add, from the `summary:`:

   - the proofs' paths, one per pass, and each pass with no proof, with the reason;
   - each proof that shows a login on screen, with its step, so the person who shares it knows;
   - the older proofs `prune-proofs` deleted or skipped;
   - a last line: `/runbooks:ui` to watch the proofs on the runbook's page.

Done when the runbook has a report whose `proofs` lists every proof saved, every step in it has a state, and the user has seen the results table and the proofs' paths before any commit question.

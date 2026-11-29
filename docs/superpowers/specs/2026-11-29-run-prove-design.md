# `run --prove` and a headless `prove`

Date: 2026-11-29. Plugin: `runbooks` (1.20.0 → 1.21.0). No tracker issue: the repository has no `.pmkit/config.yaml`.

## Intent

Today a proof (`CONTEXT.md`) needs a second run: `/runbooks:run` checks the flow, then `/runbooks:prove` runs it again to record it. A live runbook creates its test data twice, and the user waits twice. The user wants the run itself to record the proof, so the flow runs once.

Two smaller changes come with it: `prove` records headless by default, so it works without a display (SSH, CI, a cloud sandbox) and asks nothing, and `setup` asks whether every run records a proof.

## Goals

- `/runbooks:prove <id> [--mode headless|headed|chrome]`. Without `--mode`, it runs `headless` and asks nothing. `headless` is the generated script of `headed` with `headless: true`: same captions, same `.webm` per pass.
- `/runbooks:run ... --prove` records a proof of each pass of every `ui` runbook it runs in full, in mode `script` (a headless `.webm`) or `chrome` (a `.gif`). The report gets `proofs`, and `prune-proofs` deletes the older ones, as `prove` does.
- `/runbooks:run ... --no-prove` turns the config's default off for one run.
- Config key `run.prove` (`true` or `false`, default `false`, only in a stack with `ui`). With `true`, every `run` behaves as if `--prove` were typed.
- `/runbooks:setup` asks "Record a proof in every run?" (recommended: no; on a re-run, the current value).

## Non-goals

- Recording through Playwright MCP (`run --mode headless|headed`). ADR 0015 rejected it: the agent's thinking time becomes frozen video.
- Proofs for `api` runbooks. They run as they do today, with no proof and no warning beyond one line in the results.
- Proofs of partial runs.
- Changing the proof format, the caption, the proof names or the Runbooks UI gallery.

## Anti-goals

- A run that the config default blocks. A default that cannot apply only skips the proof and says so.
- A run that records a proof the user did not ask for in a mode that makes a bad one.

## Approaches

1. **`run --prove` follows `instructions/prove.md` for each runbook (chosen).** `prove.md` already says "follow `run.md` as a full run and record each pass". With `--prove`, each `ui` runbook of a `script` or `chrome` group follows `prove.md` instead of `run.md`. Recording, captions, `proofs` and `prune-proofs` stay in one place. Cost: `prove.md` today handles one runbook per brief; it must accept a group.
2. **Copy the proof rules into `run.md` behind an "if `--prove`" (rejected).** It duplicates the "Proofs" section of `run-modes.md` and the steps of `prove.md`, and the two copies drift.

## Design

### `prove`

- Modes: `headless` (default, no question), `headed`, `chrome`. In `prove`, `headless` and `headed` both mean the generated script, unlike `run`, where they mean Playwright MCP; `help` says so (interview Q1, chosen over naming it `script`). `headless` and `headed` are available under the same rule (Playwright in the manifest, Node 20.12+). `chrome` as today.
- The "no display" fallback (step 5 of `commands/prove.md`) applies only to `headed`. `headless` needs no display.
- `run-modes.md`, "Proofs": the `headed` section becomes "headless and headed (script + video)": `chromium.launch({ headless: <true for headless, false for headed>, slowMo: 250 })`. Every other rule stays. The report's `mode` is `script` for both.
- `instructions/prove.md`: "Never run it headless" becomes "never switch between headless and headed on your own".

### `run --prove`

- Accepted modes: `script` and `chrome`. A `run --prove` proof is always headless; to watch the window while it records, use `prove --mode headed` (interview Q2).
- Several runbooks: `--prove` records every `ui` runbook the selection runs in full, by ids, `--capability` or `--affected`, one after another. `/runbooks:prove` keeps its one id (interview Q3). With `--prove` and `--mode` set to another mode, stop before any run and say that a proof records only in `script` or `chrome` (ADR 0015 for the MCP modes).
- Without `--mode`, the mode question offers only `script` and `chrome`, `script` recommended, and names the others as unavailable with the reason "`--prove` records only in script or chrome".
- `--record` needs a browser mode, and `script` is not one, so `--prove --record` works only in `chrome`. With `--prove --record --mode script`, stop and say so.
- Partial run (`--steps`, `--role` or `--case`, with or without `--merge`): run as today, record no proof, and say so once in the results.
- A selection with no `ui` runbook run in full (only `api`, or every one partial): run as today, and say once in the results that no proof was recorded and why. Never refuse for this (interview Q8).
- `--prove` with `--import` is an argument error: an import brings back a `prompt` run, which never records. With only `run.prove: true`, an import records nothing and warns nothing (interview Q7).
- `api` runbooks of the selection run in their own group as today, with no proof.
- With proofs on, a `ui` runbook in a `script` or `chrome` group follows `instructions/prove.md`, with the group's run ids. A `.webm` in `script` is recorded headless.
- Each runbook runs `prune-proofs <id> --keep <run id>` after its own report, as `prove` does.
- The close (step 9 of `commands/run.md`) does not offer `/runbooks:prove <id>` for a runbook this run recorded. It lists the proofs' paths and the login-on-screen notes, as `prove`'s close does.
- Model: the group resolves with `--prove` among its flags, so a user row `run --prove` matches. No new default row: `run` and `prove` both default to `sonnet`.

### `run.prove` in the config and `--no-prove`

- `run.prove: true` means proofs are on unless `--no-prove` is typed. `--prove` and `--no-prove` together is an argument error.
- When proofs are on only because of the config, nothing blocks: in a mode other than `script` or `chrome` the run records no proof and says so once in the results. Without `--mode`, the mode question lists `script` and `chrome` first, marks `script` "(Recommended)" instead of `headless`, and labels them "records a proof"; the other modes stay, labeled "no proof" (interview Q4).
- `loadConfig` validates `run.prove` as a boolean and rejects it in a `backend` stack, as it does `design` and `upstream`.

### `setup`

- One question in step 2, only in a stack with `ui`: "Record a proof in every run?", with "No (Recommended)" and "Yes". The question text says that a proof records only in modes `script` and `chrome`, and that `--no-prove` turns it off for one run. On a re-run, recommend the current value.
- Step 3 writes `run: { prove: <answer> }`. Step 4 shows it.
- A re-run on a config with no `run` key asks the question once; it does not add the key silently as it does missing model rows (interview Q9).

### `settings`

- A new group `run` asks the same question as `setup` and writes `run.prove` (interview Q6).

### Docs and release

- `commands/run.md` (parameters, argument hint, examples), `commands/prove.md`, `instructions/prove.md`, `instructions/run.md` where it names the modes, `references/run-modes.md`, `references/config.md`, `commands/setup.md`, `commands/settings.md`, `commands/help.md`, `README.md`, `CONTEXT.md` (Proof), `codex-skills` copies, CHANGELOG, version 1.21.0.
- No new ADR: both changes are easy to reverse (interview Q5). ADR 0015's Consequences get a dated line: `prove` now records headless by default, so a missing display stops only `--mode headed`, and `run --prove` records through the same script.

## Left to the builder

- Wording of the warnings and of the setup question.
- How `prove.md` reads a brief with several runbooks (a loop over the ids, as `run.md` does).

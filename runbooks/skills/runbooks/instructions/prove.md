# Prove a runbook: instructions

When you run this file in the main session (model `inline`), the arguments and answers of the dispatch file stand in for the brief, and you start and stop the upstream server yourself.

You prove the runbooks your brief names, in the mode it gives (`headless`, `headed` or `chrome`), each under the run id it gives (`<YYYY-MM-DD-HHMM>-<runbook id>`). The main session loaded the runbooks, chose the mode and checked that Git ignores `paths.evidence`. The parameters are in `${RUNBOOKS_PLUGIN_ROOT}/commands/prove.md`.

A brief from `/runbooks:prove` names one runbook. A brief from `/runbooks:run --prove` (or `run.prove: true` in the config) may name several runbooks, and gives the mode as `run` names it: `script` means `headless` here, and `chrome` means `chrome`. Prove them one after another, in the brief's order, each under its own run id, with its own report and its own `prune-proofs` (section 4), and send one report for all of them (section 5).

A prove is a full run that also records a proof of each pass. Follow `${RUNBOOKS_PLUGIN_ROOT}/skills/runbooks/instructions/run.md` as a full run, with no `--steps`, `--role`, `--case`, `--merge`, `--waive` or `--import`. `--merge` alone in a brief from `run` is a full run; ignore it. A brief from `/runbooks:run` may carry `--record`, only in mode `chrome`: it applies as `instructions/run.md` says, and the upstream server saves each response as a fixture while the proof records. Without it in the brief, there is no `--record`. Run in mode `script` for `headless` and `headed`, and in mode `chrome` for `chrome`. The preconditions, upstream server, roles, cases, viewports, design comparison, dependency tree, report and `last-run` of `run.md` apply as it says. This file adds only what a proof changes, in run order. An `api` runbook has no screen to record: when the brief names one, report `status: blocked` and point to `/runbooks:run <id>`.

Read first: the files `run.md` tells you to read, and the "Proofs" section of `${RUNBOOKS_PLUGIN_ROOT}/skills/runbooks/references/run-modes.md`. That section holds the recording rules of both modes, the proof names and the caption.

## 1. Passes

A proof covers one pass. With role tracking on, the passes are those of `node "${RUNBOOKS_PLUGIN_ROOT}/scripts/runbooks.mjs" passes <id> --json`, in its order: one role, case and viewport each. With role tracking off (`passes` exits 2 then), the passes are the runbook's `viewports` in frontmatter order, or one pass when it has none. A pass with `noAccount` has no proof, and its steps get `no-account` as `run.md` says.

Before the first step, name each pass's proof by "Proofs" in `run-modes.md` and keep the list in pass order.

## 2. Record

Run the steps of every pass as `run.md` steps 2 to 4 say, and record each pass by "Proofs" in `run-modes.md`:

- `headless` and `headed`: the same generated script, launched with `headless: true` or `headless: false`. It logs in before the recorded context opens, shows the captions and saves one video per pass. Read the `proof` lines it prints for the paths. In `headed`, when it prints a `launch` line instead (the browser failed to start: no display on SSH, CI or a cloud sandbox), no step ran: write no report, stop the upstream server, then report `status: blocked` with the error in `blocked by:` and `next:` saying that `chrome` can record the proof instead. Never switch between `headless` and `headed` on your own: only the user's answer changes the mode. `headless` needs no display, so a `launch` line there is a real error: report it as `blocked` without the `chrome` offer. In a brief with several runbooks, a `launch` line stops the batch: the runbooks proved before it keep their reports, and the one that failed and every one after it get none. Report `status: blocked` with the error, and a `blocked by:` and a `summary:` that names every runbook not run, so `run` lists each one as `blocked` in its results.
- `chrome`: you start the recording after each pass's sign-in, inject the captions, and export and move one GIF per pass. When the GIF is not in the download folder, report `status: question` asking the user for its path.

A failed step stays in its proof. A proof that could not be saved leaves its pass without one: the run goes on, and the report's Notes say which pass and why.

## 3. Credentials on screen

The pre-login keeps secrets off most proofs. Three cases still show a login on screen, and the proof records them anyway:

- The flow types credentials itself, for example a login or a password change runbook, usually as `anonymous`. Its steps are recorded as written.
- The session does not survive `storageState` (an app that keeps it in `sessionStorage` or in memory). The script logs in again while the video records, and prints `"login": true` on that step.
- In `chrome`, the app asks for a sign-in mid-pass. The user signs in while `gif_creator` records.

In every case the password field shows only dots, and the email is a test account from `mcp.secretsFile`. Write in the report's Notes that the proof shows a login, naming the proof and the step, and repeat it in `summary:`, so the person who shares the proof knows.

## 4. Write the results

Write the report as `run.md` step 5 says, from `${RUNBOOKS_PLUGIN_ROOT}/templates/run-report.md`, and run `last-run <id> --report <run id>.md --write` as it says for a full run. In the report:

- `mode` is `script` for `headless` and `headed`, and `chrome` for `chrome`, the mode that ran the steps;
- `proofs` lists the project-relative paths of the proofs saved, in pass order, or `[]` when none was saved. A non-empty `proofs` is what marks a report written by `prove`.

Then, only when `proofs` has at least one path, delete the older proofs:

```
node "${RUNBOOKS_PLUGIN_ROOT}/scripts/runbooks.mjs" prune-proofs <id> --keep <run id>
```

A runbook keeps only its newest proofs. The script, never you, deletes the `.webm` and `.gif` files that the `proofs` keys of the runbook's older reports list, and only those inside `paths.evidence`. Delete no proof yourself. It prints `deleted <path>` for each file it deleted and `skipped <path>: <reason>` for each one it left. Screenshots and reports stay, and the older reports keep their `proofs` keys. When it exits non-zero (2, for a `--keep` report that is missing or belongs to another runbook), it deleted nothing: put its message in `summary:` and go on. With no proof saved, do not run it, so a prove that fails to record leaves the older proofs in place.

In `headless` and `headed`, delete the script after the report, as "script" in `run-modes.md` says. The videos stay.

## 5. Report

Report as `run.md` step 7 says, and add to `summary:`:

- the proof paths, one per pass with its role, case and viewport, and each pass with no proof, with the reason;
- each proof that shows a login on screen, with its step (section 3);
- the `deleted` and `skipped` lines of `prune-proofs`, or its error.

Done when each runbook of the brief has a report in which every step has a state and `proofs` lists every proof saved, the older proofs are pruned when one was saved, and the report is sent.

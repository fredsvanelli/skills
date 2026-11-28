# `/runbooks:prove`: a run that records the screen

Date: 2026-11-27. Plugin: `runbooks` (1.19.0 → 1.20.0). No tracker issue: the repository has no `.pmkit/config.yaml`.

## Intent

A PR reviewer and the product owner want to see that a flow works without running anything. `/runbooks:prove <id>` runs one `ui` runbook in the browser and records the screen at a pace a person can follow. It saves each **proof** (a video or GIF of one pass) in a folder Git ignores. The Runbooks UI plays the proof of the runbook's latest run.

The video must be short. The stretches where the screen sits still while the agent thinks between actions must not be in it.

## Goals

- `/runbooks:prove <id> [--mode headed|chrome]` runs every step of one `ui` runbook and records it:
  - `headed` records a `.webm` video;
  - `chrome` records an animated `.gif`.
- The proof shows each step's id, title and Expected, and it is slow enough to follow. No stretch is spent waiting on the agent.
- A prove is a normal full run. It writes the run report and `last_run`, and it moves `status`, as `/runbooks:run` does.
- The runbook page in the Runbooks UI plays the proofs of the newest report that has any, and warns when a newer run has none.

## Non-goals

- `api` runbooks. They have no screen to record. `prove` refuses them and points to `/runbooks:run`.
- Partial runs (`--steps`, `--role`, `--case`, `--merge`), `--record`, several ids, `--capability` and `--affected`. A prove is evidence of one whole flow. Add these when someone asks for them.
- Committing the proofs or attaching them to the PR. They stay local, like screenshots and reports. Publishing them to the PR through `utils:generate-pr-description` and the `pr-assets` branch (root ADR 0001) is a separate issue, opened after this design is approved.
- Editing the video (cutting, speed changes, sound) and new dependencies such as ffmpeg.
- Choosing which passes to record. A prove records every pass, as a full run runs every pass.
- Suggesting `prove` in `/runbooks:whats-next`. The offer at the end of `run` comes right after a green run, and `whats-next` is about the runbooks' text against the code.
- A CI workflow. The repository has none, and adding one is a separate issue.

## Anti-goals

- A long video with frozen stretches. That fails the goal even when every step passes.
- A proof that shows a secret. Login happens before the proof starts. The exceptions are in "Credentials on screen".
- A UI route that serves an arbitrary file from disk.

## Approaches

1. **headed: a temporary Playwright script with video (chosen for `headed`).** It reuses mode `script` (`run-modes.md`, "script"). The agent writes `.runbooks/tmp/<run id>.mjs` on the project's Playwright and runs it with `headless: false`, `slowMo` and `recordVideo`. The script shows a caption before each step. No agent runs while the script records, so there is no idle stretch. Cost: it needs Playwright in the project, as mode `script` does. When a fix to the script means running it again, the test data is created again, as it is in `script` today.
2. **chrome: the Claude in Chrome `gif_creator` (chosen for `chrome`).** It captures frames around actions only, with click indicators, action labels and a progress bar. Cost: a GIF is heavier and lower quality than a video. It downloads to the browser's download folder, and the agent moves it. Login stays manual, as in mode `chrome`.
3. **The Playwright MCP video tools, then cut the idle stretches (rejected).** `@playwright/mcp@0.0.83` with `--caps=devtools` has `browser_start_video`, `browser_video_chapter` and `browser_video_show_actions`. The recorder writes frames with real timestamps, so the agent's thinking time becomes frozen video, and cutting it needs ffmpeg on the machine. That is a new dependency, and nobody confirmed that the ffmpeg bundled with Playwright has the filters needed.

The user picked 1 for `headed` and 2 for `chrome`, and said a prove counts as a normal run. ADR 0015 (`runbooks/docs/adr/0015-proofs-record-through-a-generated-script.md`) records why.

## Design

### Command

New files:

- `runbooks/commands/prove.md`: dispatch only, shaped like `run.md`.
- `runbooks/skills/runbooks/instructions/prove.md`: the procedure.
- `runbooks/codex-skills/runbooks-prove/` (`SKILL.md`, `agents/openai.yaml`): the Codex mirror, as `runbooks-run`.

Parameters: `<id>` (exactly one), `--mode headed|chrome` and `--model m`.

Dispatch:

1. Load the runbook with `runbooks.mjs list --json` and stop with a reason when it cannot be proved:
   - it is an `api` runbook: point to `/runbooks:run`;
   - it is a `placeholder`: offer `/runbooks:create --from placeholder <id>`;
   - it is `deprecated` or invalid.
2. Without `--mode`, ask with `AskUserQuestion` and offer only the available modes:
   - `headed` is available when the project's manifest has `playwright` or `@playwright/test` (as for `script`) and Node is 20.12 or newer. It opens a visible window, so the person running it can watch live. Where no display exists (SSH, CI, a cloud sandbox), the browser fails to launch: the script exits before the first step, and `prove` says why and offers `chrome`. Never fall back to headless without the user's answer;
   - `chrome` is available when the `mcp__claude-in-chrome__*` tools are in the session. Codex has no Claude in Chrome, so on Codex only `headed` is offered.

   Recommend `headed`. When neither mode is available, stop and say why.
   Then check that Git ignores the proofs' folder: `git check-ignore -q <paths.evidence>`. When it is not ignored (the project moved `paths.evidence`), stop, and name the line to add to `.gitignore`. `prove` never edits `.gitignore` itself.
3. Resolve the model with `runbooks.mjs model ... prove [--model x]`. Add `prove` to `COMMAND_NAMES`, with the default `sonnet`, the same as `run` (`scripts/lib/models.mjs`, ADR 0010).
4. Run the procedure in a sub-agent by `agents.md`, or inline. The run id is `<YYYY-MM-DD-HHMM>-<id>`.
5. Show the results as `run.md` steps 7–9 do: the table, failures, the commit of the frontmatter, and the close. Then add the proofs' paths and the line `/runbooks:ui` to watch them.

### Procedure (`instructions/prove.md`)

It follows `instructions/run.md` with mode `script` (headed) or `chrome`, as a full run, and adds the proof rules below. The preconditions, the upstream server, roles, cases, viewports, design comparison, dependency tree and report writing stay as in `run.md`, and `prove.md` points to them instead of copying them. The proof rules go in a new "Proofs" section of `references/run-modes.md`, which `prove.md` points to.

**Passes.** A proof covers one pass: one role, case and viewport (`runbooks.mjs passes <id> --json`). A runbook with no roles, cases or viewports has one pass.

**Proof name.** In `<paths.evidence>/<run id>/`:

- `video.webm` or `video.gif` when there is one pass;
- otherwise the pass's parts joined with `-`: role, case (left out when it is `*` or `null`), viewport. Example: `editor-vip-team-desktop.webm`.

A pass with `no-account` has no proof.

**Older proofs.** A runbook keeps only its newest proofs (user's decision). After the new report is written with at least one proof, `prove` runs `runbooks.mjs prune-proofs <id> --keep <run id>`. The script, never the agent, deletes the proof files (`.webm`, `.gif`) that the `proofs` keys of the runbook's older reports list, and only those inside `paths.evidence` (resolved with `fs.realpathSync`), as `last-run` writes cells so the agent never does (ADR 0012). It prints each deleted path, and each path it skipped with the reason. It deletes nothing before that point, so a prove that fails to save a proof leaves the old ones. Screenshots and reports stay. The older reports keep their `proofs` keys, and the UI skips files that are gone.

**headed (script + video):**

- `chromium.launch({ headless: false, slowMo: 250 })`.
- Per pass:
  1. Log in in a context that does not record, then save `storageState`.
  2. Open the recorded context: `browser.newContext({ viewport, storageState, recordVideo: { dir: <evidence>/<run id>/, size: viewport } })`. The video starts logged in and never shows the login form or a secret. An `anonymous` pass skips the login.
- Before each step, show a caption fixed at the top of the page with `pointer-events: none`: `S03 · <title>` and the Expected (the common text plus this role's line). Keep it on screen for 1500 ms with no action. Bring it back after each navigation.
- After the step's actions, wait 1500 ms, hide the caption, take the evidence screenshot as `script` does, and show the caption again with the step's state.
- At the end of the pass, close the context and save the video with `page.video().saveAs(<name>)`, so the random file name Playwright picks does not stay. Save it also when a step failed: a failed step on video is useful evidence.
- The script keeps every other rule of `script`: its JSON lines, upstream select calls, `unmatched` checks, the parent rules, and deleting the script after the report. The videos stay.
- The report's `mode` is `script`, the mode that ran the steps. A non-empty `proofs` is what marks a report written by `prove`.

**chrome (GIF):**

- The user signs in before each pass, as in mode `chrome`. The proof starts after the sign-in: `gif_creator start_recording`, then a screenshot for the first frame.
- Before each step, the agent injects the same caption as `headed` (`S03 · <title>` and the Expected) with `javascript_tool`, then takes a screenshot, so the caption is a frame of the GIF. After the step, it updates the caption with the step's state and takes another screenshot. It brings the caption back after a navigation.
- Each step runs as in mode `chrome`. After the last step of the pass, take a screenshot, then `stop_recording`, then `export` with `download: true`, `filename: <run id>-<name>.gif` and the default options (labels, clicks, progress bar on).
- Move the file from the download folder (`~/Downloads` by default) to `<paths.evidence>/<run id>/<name>.gif`. When it is not there, ask the user for its path. When it cannot be found, the run goes on without that proof, and Notes say why.
- The report's `mode` is `chrome`.

### Credentials on screen

The pre-login keeps secrets off most proofs. Two cases still show a login on screen, and `prove` records them anyway (the user's decision):

- **The flow types credentials itself**, for example a login or a password change runbook, usually as `anonymous`. Its steps are recorded as written.
- **The session does not survive `storageState`** (an app that keeps it in `sessionStorage` or in memory). When the recorded page lands on `loginPath`, the script logs in again while the video records.

In both cases the password field shows only dots, and the email is a test account from `mcp.secretsFile`. The report's Notes say that the proof shows a login and which step. The summary repeats it, so the person sharing the video knows.

### Report

`templates/run-report.md` gets one new frontmatter key after `viewports`:

```yaml
proofs: [<project-relative paths of the proofs, in pass order; [] when none>]
```

`scripts/lib/reports.mjs` reads it as `proofs: string[]` (`[]` when absent or not a list), so old reports stay valid. Only `prove` writes it.

### Runbooks UI

**Data.** `runbookView` (`scripts/lib/explore.mjs`) adds `proof`. It comes from the newest report of the runbook whose `proofs` has at least one file that exists:

```js
proof: { run, date, result, files: [{ index, label, type: 'video' | 'gif' }], newerRun: { name, date, result } | null } | null
```

`label` is the file name without its extension. `listReports` already sorts newest first. `newerRun` is the newest report newer than the proof's report (partial runs included), or null. It exists so a green proof from Monday never hides a failed run from Wednesday.

**File route.** `GET /media/runs/<report name>/<index>` sits outside `/api`, because a `<video src>` cannot send the `x-runbooks` header. It runs no command and serves only a file that all of these allow:

- the name matches `RUN_NAME` and is a file in the directory listing (`reportByName`);
- `index` is an integer inside `proofs`;
- the path, resolved from the project root with `fs.realpathSync`, sits inside `paths.evidence`, resolved the same way;
- the extension is `.webm` (`video/webm`) or `.gif` (`image/gif`).

Anything else gets 404. The route supports `Range: bytes=a-b` with a 206 response and `Accept-Ranges: bytes`, so seeking works. The existing host check covers this route too.

**Page.** `templates/ui.html` adds a "Latest proof" block to the runbook page when `proof` is not null:

- one player per pass, in the order of `passes`, with its label (`editor-desktop`): `<video controls preload="metadata">` for webm, `<img>` for gif;
- a line with the run id, date, result and a link to that report;
- with `newerRun`, a warning above the players: "Recorded on <date> (<result>). A newer run exists: <date>, <result>", linking to that report.

**Copy.** The project copy `runbooks-ui.mjs` is generated from these modules (ADR 0013). After the upgrade, `/runbooks:setup` refreshes it, as on every version.

### Docs and release

- `commands/help.md`: the `prove` row, and `prove` in the area map. It says that `prove --mode headed` runs a Playwright script in a visible window, not the Playwright MCP server that `run --mode headed` uses.
- `runbooks/README.md` and `templates/readme.md`: the command.
- `references/run-modes.md`: the "Proofs" section.
- `commands/run.md`, step 9 (Close): after a full run (no `--steps`, `--role` or `--case`) of a `ui` runbook with `result: passed`, offer `/runbooks:prove <id>` to record a proof for the PR's reviewers. (User's decision.)
- `references/format.md`: the `proofs` key.
- `CHANGELOG.md` 1.20.0, and both `plugin.json` files at 1.20.0.
- `runbooks/CONTEXT.md`: the term **Proof** (done in Interview).

### Tests (`node:test`, `npm --prefix runbooks test`)

- `reports`: `proofs` read from frontmatter, `[]` when it is missing or not a list.
- `explore`: `proof` is the newest report with an existing file, skips reports whose files are gone, and is null when no report has a file. `newerRun` names a newer report without proofs, and is null when the proof's report is the newest.
- `ui-server`:
  - full GET of a listed webm and gif, with the right content type;
  - a 206 with the right bytes for a Range request;
  - 404 for an index out of bounds, a report not on disk, a path outside `paths.evidence` (including `..` and a symlink out), and another extension;
  - no `x-runbooks` header needed on `/media`.
- `prune-proofs`: deletes the older reports' proof files and keeps the `--keep` report's. It skips a path outside `paths.evidence` (`..` and a symlink out), another extension, and a missing file. It leaves screenshots, reports and other runbooks' proofs alone.
- `models`: `prove` is a command, with the default `sonnet` on Claude.
- `plugin`: the command list includes `prove`, and the Codex mirror exists.

### E2E (Check step)

The user chose `@playwright/test`, as a devDependency of `runbooks/` used only for E2E. This is the project's first E2E tool, so `CLAUDE.md` names it in Tech stack. The test starts `ui-server` on a fixture project with one report that has a `.webm` and a `.gif` proof, and checks three things:

- the runbook page's `<video>` loads (`readyState >= 1`);
- the GIF's `<img>` shows;
- the warning shows when a newer run exists.

The repository has no CI. In the Ship step, the unit tests and this E2E test run locally, and the PR says the repository has no CI. `runbooks/README.md` gets a development line on installing the browser (`npx playwright install chromium`) and running the E2E test.

`prove` itself needs a real app and an agent, so the E2E test leaves it out. The agent writes its script at run time, so no fixed code exists to unit-test. `plugin.test.mjs` checks the instruction text instead, as it does for other commands: the pre-login before `recordVideo`, `saveAs`, `prune-proofs` after the report, and the `check-ignore` stop. One real `prove` against a sample app goes in the PR as a manual check.

## Left to the builder

- The caption's markup and style. It must be readable at the smallest viewport and must not take clicks.
- How the script brings the caption back after a navigation: `page.on('load')`, or an init script that reads the current caption from `window`.
- The exact `slowMo` and hold times. Start at 250 ms and 1500 ms, and tune them after watching one real proof.

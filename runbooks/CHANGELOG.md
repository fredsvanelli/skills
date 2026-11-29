# Changelog

## 1.21.0 — 2026-11-29

### Added

- `/runbooks:run --prove` records a proof of each pass of every `ui` runbook the run executes in full, so the flow runs once and not twice (`run`, then `prove`). It records only in mode `script` (a headless `.webm`) or `chrome` (a `.gif`), through the same steps as `/runbooks:prove`, and `prune-proofs` deletes the older proofs of each runbook. A partial run (`--steps`, `--role` or `--case`) records no proof and says so, and so does a selection with no `ui` runbook run in full. `--prove` with another `--mode`, `--prove --record --mode script`, `--prove --no-prove` and `--prove --import` are argument errors.
- `/runbooks:run --no-prove` turns proofs off for one run.
- The config key `run.prove` (`true` or `false`, default `false`, only in a stack with `ui`) makes every `run` behave as if `--prove` were typed. The config never blocks a run: where it cannot apply, the run goes on without a proof and says so once in the results.
- `/runbooks:setup` asks "Record a proof in every run?" in a stack with `ui`, and writes `run.prove`.
- `/runbooks:settings` has a `run` group that asks the same question and changes `run.prove`.

### Changed

- `/runbooks:prove` records headless by default and no longer asks the mode. `--mode headless` (default) and `--mode headed` both run the generated Playwright script, headless or in a visible window, and the report's `mode` is `script` for both. In `prove`, they differ from `run`, where they mean the Playwright MCP server.
- A missing display stops only `prove --mode headed`. `headless` needs no display, so it works over SSH, in CI and in a cloud sandbox.

## 1.20.0 — 2026-11-27

### Added

- `/runbooks:prove <id> [--mode headed|chrome]` runs one `ui` runbook as a full run and records a proof of each pass, so a PR reviewer or product owner can watch the flow without running it. `headed` runs a temporary Playwright script in a visible window, with `slowMo` and a caption for each step (its id, title and Expected), and saves a `.webm`. `chrome` records a `.gif` with Claude in Chrome's `gif_creator`. Proofs go in `<paths.evidence>/<run id>/`, which Git must ignore. Like `/runbooks:run`, it writes the report and `last_run`. ADR 0015 records why `headed` records through a script and not the Playwright MCP video tools. Codex offers only `headed`.
- The run report's `proofs` frontmatter key lists the proof files as project-relative paths, in pass order.
- `runbooks.mjs prune-proofs <id> --keep <run id>` deletes the proof files of a runbook's older reports. It deletes only inside `paths.evidence`.
- The runbook page in the Runbooks UI has a "Latest proof" block. It shows the newest proof as a gallery of thumbnails, one per pass, with the duration and a play button; clicking one opens the player above the gallery. It warns when a newer run has no proof. A new `/media/runs/<report>/<index>` route serves the proof files with range requests.
- `/runbooks:run` offers `/runbooks:prove <id>` after a full `ui` run that passed.
- `runbooks/CONTEXT.md` defines **Proof**.
- `/runbooks:setup` refreshes the project's UI copy (`runbooks-ui.mjs`) for this version, as it does on every upgrade.

## 1.19.0 — 2026-11-11

### Changed

- `/runbooks:to-test` writes a live `ui` script as one serial `describe` with one test per step, named as in a mocked script (`S01 <title>`, with ` as <role>`, ` in <case>` and ` @ <viewport>` when they apply). The tests share one page and one login. Playwright uses `test.describe.configure({ mode: 'serial' })`, and Cypress uses `testIsolation: false` with a `beforeEach` that skips the rest after a failure. ADR 0014 records why.
- `/runbooks:run --mode test` now runs live `ui` runbooks too. Before, it ran only `api` runbooks and mocked `ui` runbooks.
- `/runbooks:to-test` treats a live script in the old shape (one test with a `test.step` or `cy.log` per step) as an adopted script and rewrites each block into the test of its step. Until then, mode `test` is not offered for it, and the mode question says why.

### Added

- `junit` tests for Playwright JUnit names with the describe title before the test (`<describe> › S01 ...`), for steps skipped after a failure in a serial describe, and for the old live shape.

## 1.18.1 — 2026-10-28

### Fixed

- Show the report file's full project-relative path below the run title in the history UI, with a copy button and success or failure feedback.
- Include the report path in the report detail API response.

## 1.18.0 — 2026-10-28

### Added

- Add `list` flags `--failed`, `--active`, `--draft`, `--outdated`, `--blocked` and `--placeholder`. Combine these flags with OR, without duplicate runbooks; omit filters to list all runbooks.
- Keep existing capability, feature, tag, status, path and role filters as constraints on the selected states.
- Document the flags and cover individual selections, additive combinations and unfiltered listing with CLI tests.

## 1.17.1 — 2026-10-28

### Fixed

- Codex setup now inspects local model availability and selects explicit models by task complexity instead of silently copying inherited session defaults. Reconfiguration reviews legacy inheritance rows and shows the proposed routing.

## 1.17.0 — 2026-10-28

### Added

- OpenAI Codex support alongside Claude Code, with a Codex marketplace entry, plugin manifest and 26 command skills that reuse the existing procedures.
- Separate `codex.models` configuration, `--runtime codex` model resolution, inherited session models and explicit supported model IDs. Existing Claude model configuration keeps its behavior.
- Codex setup/settings for `.codex/config.toml` and `AGENTS.md`, native subagent dispatch/resumption, and host-specific upgrade instructions.
- Packaging, path portability and model-isolation tests, plus installation and invocation documentation for both hosts.

### Changed

- Resolve plugin resources from the loaded entry's location rather than requiring `CLAUDE_PLUGIN_ROOT`.
- Adapt questions and browser discovery to the tools available in the active host. Missing tools never imply a successful execution.
- Use exported design files when the Artifact integration is absent; inspect the active host's MCP configuration when recommending next steps.
- Apply the setup commit policy explicitly to Codex project configuration.

### Upgrade

Restart the host after updating the plugin, then run setup (`/runbooks:setup` on Claude or `$runbooks:runbooks-setup` on Codex) to refresh the project's generated UI and upstream server copies to 1.17.0. Existing runbook data and Claude model rows remain supported.

[Release comparison](https://github.com/fredsvanelli/skills/compare/runbooks-v1.15.0...runbooks-v1.17.0) includes the previously unreleased 1.16.x changes below.

## 1.16.2 — 2026-10-28

- Handle multiline, side-effect and double-quoted imports when generating the UI copy, skip paths in comments/strings, and reject dynamic imports.
- Report temporary-directory write failures clearly and handle UI-copy errors or a project-customized `runbooks:ui` script.
- Stop the npm-started UI server when its parent exits while preserving direct-node usage.

## 1.16.1 — 2026-10-28

- Stop the upstream server when its npm parent exits, preventing a leftover process from holding the port. Direct-node execution remains suitable for CI.

## 1.16.0 — 2026-10-28

- Generate a standalone UI server copy in the consumer project and start it through `npm run runbooks:ui`.
- Add `ui-copy` to write/check that copy and add the UI script alongside `runbooks:upstream`.
- Replace only the package script explicitly approved by the user through `package-script --only`.

Earlier release notes are available in [GitHub Releases](https://github.com/fredsvanelli/skills/releases).

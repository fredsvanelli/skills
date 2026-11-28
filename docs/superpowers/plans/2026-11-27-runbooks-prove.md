# `/runbooks:prove` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `/runbooks:prove <id>`. It runs one `ui` runbook and records a short proof per pass: a `.webm` from a generated Playwright script, or a `.gif` from Claude in Chrome. The Runbooks UI plays the newest proof.

**Architecture:** The command reuses the existing run flow:
- it runs as mode `script` (headed) or `chrome`, as a full run;
- it adds a `proofs` frontmatter key to the run report;
- `runbooks.mjs prune-proofs` deletes the older proofs.

One new module, `scripts/lib/proofs.mjs`, decides whether a path is a servable proof. Both the UI's `/media` route and `prune-proofs` use it. `runbookView` exposes the newest proof, and `templates/ui.html` plays it.

**Tech Stack:** Node 18+ ES modules with no runtime dependencies. Unit tests run on `node:test`. The E2E test (Check step only) runs on `@playwright/test@1.64.1`.

**Spec:** `docs/superpowers/specs/2026-11-27-runbooks-prove-design.md`

## Global Constraints

- The plugin has no runtime dependencies. `@playwright/test` is a devDependency of `runbooks/`, pinned exactly (`1.64.1`), and only E2E uses it.
- Proof file types: `.webm` served as `video/webm`, and `.gif` served as `image/gif`. Nothing else is a proof.
- Proofs live in `<paths.evidence>/<run id>/`. Name: `video.<ext>` for one pass; otherwise role, case and viewport joined with `-`, leaving out a case of `*` or `null`.
- A path is servable or deletable only when `fs.realpathSync` puts it inside `fs.realpathSync(<root>/<paths.evidence>)`.
- `/media/runs/<report name>/<index>` needs no `x-runbooks` header. It keeps the existing Host check, and every failure is a 404.
- Default model of `prove`: `sonnet` on Claude, `inherit` on Codex.
- Version 1.20.0 in `runbooks/.claude-plugin/plugin.json` and `runbooks/.codex-plugin/plugin.json`.
- Starting values: `slowMo: 250` and a 1500 ms hold per step.
- Docs follow the plugin's existing style: short sentences, present tense, no em dash in new text.

## Review Focus

1. **Range edge forms.** `bytes=500-`, `bytes=-500` and an unsatisfiable `bytes=99999999-` must answer 206, 206 and 416, never 500. Task 4 tests it.
2. **Hand-edited `proofs` entries** (a number, an absolute path such as `/etc/passwd.webm`, `../../x.gif`) must give 404 or "skipped", never a file outside `paths.evidence`. Tasks 2 and 4 test it.
3. **A proof deleted after the page loaded.** The route answers 404, not 500, and `runbookView` skips that report. Tasks 3 and 4 test it.
4. **`prune-proofs` with a wrong `--keep`** (no such report, or another runbook's report) must exit 1 and delete nothing. Task 2 tests it.
5. **Runbook ids that share a prefix** (`billing.pay` and `billing.pay-later`). Pruning one never touches the other's proofs. Task 2 tests it.

---

### Task 1: The report's `proofs` key

**Files:**
- Modify: `runbooks/scripts/lib/reports.mjs` (`readReport`)
- Modify: `runbooks/templates/run-report.md` (frontmatter, after `viewports`)
- Modify: `runbooks/skills/runbooks/references/format.md` (where the report frontmatter keys are described)
- Test: `runbooks/scripts/reports.test.mjs`

**Interfaces:**
- Produces: every report object from `listReports` and `reportByName` has `proofs: string[]`.

- [ ] **Step 1: Write the failing tests** in `reports.test.mjs`, using the file's `report({ extra })` helper:
  - `test('reports read proofs as a list of paths')`: `extra: 'proofs: [.runbooks/evidence/r1/video.webm]\n'` → `assert.deepEqual(listReports(...)[0].proofs, ['.runbooks/evidence/r1/video.webm'])`
  - `test('proofs is [] when missing or not a list')`: no key → `[]`; `proofs: oops` → `[]`; `proofs: [a.webm, 3]` → `['a.webm', '3']` (mapped with `String`, as `roles` is)
- [ ] **Step 2: Run** `npm --prefix runbooks test -- --test-name-pattern proofs`. Expected: FAIL, because `proofs` is undefined.
- [ ] **Step 3: Implement.** In `readReport`, add `proofs: Array.isArray(data.proofs) ? data.proofs.map(String) : []` next to `viewports`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Update the template and the format reference.** Add this line after `viewports:` in `templates/run-report.md`:
  `proofs: [<project-relative paths of the proofs, in pass order; [] when none. Only /runbooks:prove writes it>]`
  Then describe the key in `format.md` in one sentence.
- [ ] **Step 6: Commit** `feat(runbooks): read a report's proofs`

### Task 2: `proofs.mjs` and `runbooks.mjs prune-proofs`

**Files:**
- Create: `runbooks/scripts/lib/proofs.mjs`
- Modify: `runbooks/scripts/runbooks.mjs` (help text near the `last-run` line, `PROJECT_COMMANDS`, the dispatch `else if`)
- Test: `runbooks/scripts/proofs.test.mjs` (new)

**Interfaces:**
- Consumes: `listReports(root, runbooksDir, id)` and the `proofs` key from Task 1.
- Produces:
  - `export const PROOF_TYPES = { '.webm': 'video/webm', '.gif': 'image/gif' }`
  - `export function checkProof(root, config, rel): { file: string, type: string } | { reason: 'not a path' | 'not a proof file' | 'missing' | 'outside evidence' }`. `file` is the real absolute path. `type` is the content type. The checks run in this order: `typeof rel === 'string'` and not empty; extension in `PROOF_TYPES` (lower-cased); `fs.realpathSync(path.resolve(root, rel))` exists; the real path starts with `realpath(evidence) + path.sep`. When the evidence folder is missing, the result is `outside evidence`.
  - `export function pruneProofs(root, config, id, keepRun): { kept: string, deleted: string[], skipped: { path: string, reason: string }[] }`. `keepRun` is a run id (`2026-11-27-1400-billing.pay`) or a report name with `.md`. It throws `Error('no report "<name>" in _runs')` when the kept report is missing, and `Error('report <name> belongs to <other id>')` when it belongs to another runbook. It throws before it deletes anything.
  - CLI: `runbooks.mjs prune-proofs <id> --keep <run id> [--json]`. Text output has one line per file, `deleted <rel>` or `skipped <rel>: <reason>`. `--json` prints the object. A thrown error exits 1, through the existing `finish` path.

- [ ] **Step 1: Write the failing tests** in `proofs.test.mjs`. Each test builds a temp project: a `runbooks.config.json` with `paths.evidence: '.runbooks/evidence'`, `_runs/` reports written with the Task 1 helper shape, and proof files under `.runbooks/evidence/<run>/`.
  - `checkProof accepts a webm and a gif inside evidence`: returns the `{ file, type }` objects with `video/webm` and `image/gif`
  - `checkProof rejects a non-string, another extension, a missing file, ../ outside evidence, an absolute path outside evidence, and a symlink inside evidence that points out`: returns the reasons, one per case, as listed above
  - `pruneProofs deletes the older reports' proofs and keeps --keep's`: reports r1 (older) and r2 (keep), each with `video.webm` → r1's file is gone, r2's stays, `deleted` lists r1's rel path
  - `pruneProofs leaves screenshots, reports and other runbooks' proofs`: `S01.png` in r1's folder stays, the r1 report stays, and the proofs of a `billing.pay-later` report stay when pruning `billing.pay`
  - `pruneProofs skips what checkProof rejects`: an older report with `proofs: [/etc/hosts.webm, ../x.gif]` → both in `skipped` with their reasons, nothing deleted
  - `pruneProofs throws and deletes nothing when --keep is missing or another runbook's`: `assert.throws(..., /no report/)` and `/belongs to/`, and every proof file still exists
  - `prune-proofs CLI prints deleted and skipped lines and exits 1 on a bad --keep`: run it through `run([...])` from `./runbooks.mjs`, as `cli.test.mjs` does
- [ ] **Step 2: Run** `node --test runbooks/scripts/proofs.test.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `proofs.mjs` with the signatures above, using `listReports` to find the older reports (every report of `id` except the kept one). Then wire the CLI: one help line in the same format as `last-run`, `'prune-proofs'` in `PROJECT_COMMANDS`, and `else if (command === 'prune-proofs') stdout = commandPruneProofs(root, config, options, positionals)`. The id is read as `commandLastRun` reads it.
- [ ] **Step 4: Run** `npm --prefix runbooks test`. Expected: PASS, with no other test broken.
- [ ] **Step 5: Commit** `feat(runbooks): prune-proofs keeps only a runbook's newest proofs`

### Task 3: `runbookView` exposes the newest proof

**Files:**
- Modify: `runbooks/scripts/lib/explore.mjs` (`runbookView`)
- Test: `runbooks/scripts/explore.test.mjs`

**Interfaces:**
- Consumes: `listReports` (newest first, with `proofs`) and `checkProof` from Task 2.
- Produces: `runbookView(...)` returns this extra key:
  `proof: { name: string, run: string, date: string|null, result: string|null, files: { index: number, label: string, type: 'video'|'gif' }[], newerRun: { name: string, date: string|null, result: string|null } | null } | null`
  - `name` is the report file name, which the media URL uses.
  - `index` is the position in that report's `proofs`, so the files that were skipped keep their indexes.
  - `label` is `path.basename(rel, ext)`.
  - `newerRun` is the newest report newer than the proof's report, partial runs included. It is null when the proof's report is the newest.

- [ ] **Step 1: Write the failing tests** with the file's `withProject` and `REPORT(extra, table)` helpers:
  - `proof is null when no report has a proof file`
  - `proof is the newest report with an existing proof file, and skips one whose files are gone`: r3 (newest) lists a missing file, r2 lists `editor-desktop.webm` and `editor-mobile.gif` (both exist), r1 lists one → `proof.name` is r2's, `files` is `[{ index: 0, label: 'editor-desktop', type: 'video' }, { index: 1, label: 'editor-mobile', type: 'gif' }]`, and `newerRun.name` is r3
  - `newerRun is null when the proof's report is the newest`
- [ ] **Step 2: Run** `node --test runbooks/scripts/explore.test.mjs`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** `function proofOf(root, config, id)` in `explore.mjs` and spread `proof: proofOf(root, config, rb.id)` into the object `runbookView` returns.
- [ ] **Step 4: Run** `npm --prefix runbooks test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(runbooks): runbook view names its newest proof`

### Task 4: The `/media` route

**Files:**
- Modify: `runbooks/scripts/ui-server.mjs` (`route`)
- Test: `runbooks/scripts/ui-server.test.mjs`

**Interfaces:**
- Consumes: `reportByName` (`proofs`) and `checkProof` / `PROOF_TYPES` from Task 2.
- Produces: `GET /media/runs/<report name>/<index>` with these answers:
  - `200` with `content-type`, `content-length`, `accept-ranges: bytes` and `cache-control: no-store`;
  - `206` with `content-range: bytes a-b/size` for a satisfiable `Range`;
  - `416` with `content-range: bytes */size` for an unsatisfiable range;
  - `404` JSON `{ error: 'not found' }` for everything else.

- [ ] **Step 1: Write the failing tests.** Copy into the fixture root a report `2026-10-02-0900-billing.issue-invoice.md` with `proofs: [.runbooks/evidence/2026-10-02-0900-billing.issue-invoice/video.webm, .runbooks/evidence/2026-10-02-0900-billing.issue-invoice/video.gif, /etc/hosts.webm]`, and write 1000 bytes to each proof file. Request them with plain `fetch`, with no `x-runbooks` header:
  - `/media serves a listed webm and gif without the x-runbooks header`: 200, `video/webm` and `image/gif`, a body length of 1000, and `accept-ranges` equal to `bytes`
  - `/media answers a Range with 206 and the right bytes`: `bytes=0-99` → 206, `content-range: bytes 0-99/1000`, 100 bytes equal to the file's first 100; `bytes=900-` → bytes 900–999; `bytes=-100` → the last 100
  - `/media answers 416 for a range past the end`: `bytes=5000-` → 416, `content-range: bytes */1000`
  - `/media answers 404 for anything not a listed proof inside evidence`: index 2 (`/etc/hosts.webm`), index 3 (out of bounds), index `x`, an unknown report name, `../` in the name, and a listed file deleted before the request
  - `/media keeps the Host check`: `Host: evil.example` → 403
- [ ] **Step 2: Run** `node --test runbooks/scripts/ui-server.test.mjs`. Expected: the new tests FAIL with 404 or 403 where 200 is expected.
- [ ] **Step 3: Implement.** In `route`, before the `first !== 'api'` line, add a branch for `first === 'media' && second === 'runs'`. Put a one-line comment above it: `<video src>` cannot send `x-runbooks`; the route runs no command and serves only listed proofs inside `paths.evidence`. Parse `Range` with `/^bytes=(\d*)-(\d*)$/` and stream the file with `fs.createReadStream(file, { start, end })`. Take `index` only when it matches `/^\d+$/`.
- [ ] **Step 4: Run** `npm --prefix runbooks test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(runbooks): UI serves proofs with range requests`

### Task 5: "Latest proof" on the runbook page

**Files:**
- Modify: `runbooks/templates/ui.html` (`runbookPage`, the `tab === 'runbook'` branch, plus a `proofPanel(rb)` helper next to `reviewBanner`, and CSS for `.proof` in the page's style block)

**Interfaces:**
- Consumes: `rb.proof` from Task 3, and `/media/runs/<name>/<index>` from Task 4.
- Produces: `function proofPanel(rb): Node[]`, which returns `[]` when `rb.proof` is null.

- [ ] **Step 1: Implement `proofPanel`.** The panel has:
  - a heading `Latest proof`;
  - when `newerRun` is set, a warning element (class `warn`, the same look as `reviewBanner`) with the text `Recorded on <date> (<result>). A newer run exists: <date>, <result>`, linking to `reportHash(rb.id, newerRun.name)`;
  - a line with the run, date, result and a link to `reportHash(rb.id, proof.name)`;
  - per file: a figure with `figcaption` = `label`, and `<video controls preload="metadata" src="/media/runs/<enc(name)>/<index>">` for `video`, or `<img alt="<label>" src=...>` for `gif`. Use `max-width: 100%`, so the page does not scroll sideways at phone width.

  Insert `...proofPanel(rb)` right after `...reviewBanner(rb)`.
- [ ] **Step 2: Verify by hand.** Start `node runbooks/scripts/ui-server.mjs --root <a temp copy of scripts/__fixtures__/project with Task 4's report and real small webm/gif files>`. Open `#/runbook/billing.issue-invoice` and check that the video plays and seeks, the GIF shows, and the warning appears after adding a newer report without proofs. (Task 9 automates this.)
- [ ] **Step 3: Run** `npm --prefix runbooks test`. Expected: PASS. The `ui-copy` tests still embed the page.
- [ ] **Step 4: Commit** `feat(runbooks): runbook page plays its latest proof`

### Task 6: The `prove` command, its procedure and the Codex mirror

**Files:**
- Modify: `runbooks/scripts/lib/models.mjs`. Add `'prove'` to `COMMAND_NAMES` after `'run'`, and `prove: 'sonnet'` to `DEFAULT_MODELS` on the `run: 'sonnet'` line.
- Create: `runbooks/commands/prove.md` (frontmatter: `description`, `argument-hint: "<id> [--mode headed|chrome] [--model <model>]"` and `disable-model-invocation: true`; same skeleton as `run.md`: runtime line, Parameters table, Dispatch steps 1–5 from the spec's "Command" section)
- Create: `runbooks/skills/runbooks/instructions/prove.md` (the spec's "Procedure", "Older proofs" and "Credentials on screen". It points to `instructions/run.md` and to `references/run-modes.md` "Proofs" and does not copy them)
- Modify: `runbooks/skills/runbooks/references/run-modes.md` (new `## Proofs` section after `## chrome`, with the spec's headed and chrome rules, the proof names and the caption)
- Create: `runbooks/codex-skills/runbooks-prove/SKILL.md` and `agents/openai.yaml`, copied from `runbooks-run`, with `run` replaced by `prove` and the description taken from `prove.md`
- Test: `runbooks/scripts/models.test.mjs`, `runbooks/scripts/plugin.test.mjs`

**Interfaces:**
- Consumes: `prune-proofs` (Task 2), the `proofs` key (Task 1), and the existing `passes`, `last-run`, `list` and `model` subcommands.

- [ ] **Step 1: Write the failing tests:**
  - `models.test.mjs`: `prove runs on sonnet` → `r('prove').model === 'sonnet'`
  - `plugin.test.mjs`: add `'prove'` to `COMMANDS['']` between `orchestrator` and `run`. Add `test('prove pins its proof rules')`, which reads `instructions/prove.md` together with the `## Proofs` section of `run-modes.md` and asserts these patterns:
    - `/storageState/`, plus the pre-login appearing before `recordVideo` (index comparison);
    - `/saveAs/`;
    - `/prune-proofs <id> --keep <run id>/`, appearing after the report is written;
    - `/git check-ignore -q/`;
    - `/slowMo: 250/` and `/1500 ms/`;
    - `/gif_creator/` and `/javascript_tool/`;
    - `/api.*\/runbooks:run/` (the refusal).
- [ ] **Step 2: Run** `npm --prefix runbooks test`. Expected: FAIL in models, plugin and portability (missing command and missing mirror).
- [ ] **Step 3: Write** the model rows and the five files above, from the spec.
- [ ] **Step 4: Run** `npm --prefix runbooks test`. Expected: PASS, including `portability.test.mjs` for the mirror and the `${RUNBOOKS_PLUGIN_ROOT}` path check.
- [ ] **Step 5: Commit** `feat(runbooks): add /runbooks:prove`

### Task 7: Point to `prove` from `run`, the help and the READMEs

**Files:**
- Modify: `runbooks/commands/run.md` step 9 (Close). After a full run (no `--steps`, `--role` or `--case`) of a `ui` runbook with `result: passed`, offer `/runbooks:prove <id>` to record a proof for the PR's reviewers.
- Modify: `runbooks/commands/help.md` (the command row, and `prove` in the area map next to `run`). It says that `prove --mode headed` runs a Playwright script in a visible window, not the Playwright MCP server that `run --mode headed` uses.
- Modify: `runbooks/README.md` and `runbooks/templates/readme.md` (the command list)
- Test: `runbooks/scripts/plugin.test.mjs`

- [ ] **Step 1: Write the failing test** `test('run offers prove after a full green ui run')`: `run.md` matches `/\/runbooks:prove <id>/`, and `help.md` matches `/prove/` and `/not the Playwright MCP/`.
- [ ] **Step 2: Run** `npm --prefix runbooks test`. Expected: FAIL.
- [ ] **Step 3: Edit** the four files.
- [ ] **Step 4: Run** `npm --prefix runbooks test`. Expected: PASS.
- [ ] **Step 5: Commit** `docs(runbooks): point to prove from run, help and the READMEs`

### Task 8: Release 1.20.0

**Files:**
- Modify: `runbooks/.claude-plugin/plugin.json` and `runbooks/.codex-plugin/plugin.json` (`"version": "1.20.0"`)
- Modify: `runbooks/CHANGELOG.md` (a new `## 1.20.0 — <date>` section with `### Added`: `/runbooks:prove`, the `proofs` report key, `prune-proofs`, the `/media` route and the "Latest proof" block, and the `run` offer. It also says that `/runbooks:setup` refreshes the UI copy)

- [ ] **Step 1: Edit** the three files.
- [ ] **Step 2: Run** `npm --prefix runbooks test` and `node --test "utils/**/*.test.mjs"`. Expected: PASS. Version tests that compare both manifests pass.
- [ ] **Step 3: Commit** `chore(runbooks): release 1.20.0`

### Task 9 (C Check step): E2E of the runbook page's proof

Runs in the Check step, after Execute. The user already chose the tool in Interview.

**Files:**
- Modify: `runbooks/package.json` (`devDependencies: { "@playwright/test": "1.64.1" }`, `"e2e": "playwright test"`)
- Create: `runbooks/playwright.config.mjs` (`testDir: 'e2e'`, chromium only, `webServer` none: the test starts the server itself)
- Create: `runbooks/e2e/proof.spec.mjs`, `runbooks/e2e/fixtures/` (a 1-second `proof.webm` and a small `proof.gif`, made once with Playwright `recordVideo` and committed)
- Modify: `runbooks/README.md` (a development line: `npm --prefix runbooks ci && npx --prefix runbooks playwright install chromium && npm --prefix runbooks run e2e`)
- Modify: root `CLAUDE.md` Tech stack: E2E tests are `@playwright/test` in `runbooks/e2e`, run with `npm --prefix runbooks run e2e`

- [ ] **Step 1: Write** `proof.spec.mjs`. It copies `scripts/__fixtures__/project` to a temp dir, adds a report with the two fixture proofs, starts `createUiServer` on port 0, and opens `#/runbook/billing.issue-invoice`. It asserts:
  - `video` reaches `readyState >= 1` (`expect.poll`);
  - the `img` has `naturalWidth > 0`;
  - the warning is hidden;
  - after a newer report without proofs is written and the page reloads, the warning text matches `/A newer run exists/`.
- [ ] **Step 2: Run** `npm --prefix runbooks run e2e`. Expected: PASS.
- [ ] **Step 3: Commit** `test(runbooks): e2e of the runbook page's proof`, with `runbooks/package-lock.json` from `npm install`. The root `.gitignore` already ignores `node_modules/`.

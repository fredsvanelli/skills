---
description: Prepare this project for runbooks (stack, test libraries, design reference, folders, config, agents block, MCP servers)
argument-hint: "[--model <model>]"
disable-model-invocation: true
---

# Runbook setup

Before following this procedure, read [runtime setup](../skills/runbooks/references/runtime.md). Resolve the plugin root from this file's real location and use the active host's tools and argument handling. Do this also when this entry is invoked directly.

Arguments: `$ARGUMENTS`

## Parameters

| Parameter | Use |
|---|---|
| `--model m` | run this command in a sub-agent on that model: `inline` (the main session runs it, the default), `haiku`, `sonnet`, `opus` or `fable` on Claude; `inherit` or an available model ID on Codex |

Run `/runbooks:setup` on its own; running it again reconfigures the project and shows the diff of every file before writing. To change one part of the config, such as the design reference or the commit policy, `/runbooks:settings` asks only about that part.

Prepares the project so the other `/runbooks:*` commands work. Running it again is safe: show the diff of every file you would change and write only after the user approves.

Read first: `${RUNBOOKS_PLUGIN_ROOT}/skills/runbooks/references/config.md` and `${RUNBOOKS_PLUGIN_ROOT}/skills/runbooks/references/commits.md`.

Run `git status --porcelain` now and keep the list: a file that is already dirty changes how its commit works (`commits.md`).

## Model

With `--model` set to a value other than `inline`, follow "Dispatch steps" in `${RUNBOOKS_PLUGIN_ROOT}/skills/runbooks/references/agents.md` with this file as the instructions file, and the sub-agent skips this section. Otherwise follow the file below as usual.

## Host-specific files

Use the active host from runtime setup. Here **MCP config** means `.mcp.json`
(`mcpServers`) on Claude, or `.codex/config.toml` (`mcp_servers` tables) on Codex.
For Codex, merge TOML tables as runtime setup describes; JSON templates are source
values, not text to paste into TOML. Preserve other servers/keys and only replace
approved fields. New server definitions include absolute project paths for
secrets/evidence, so the MCP process need not share the agent's working directory.
The **model block** is `models` on Claude or `codex.models` on Codex; read/write
only that block, and pass the active runtime to every model helper.

## 1. Detect

Collect without asking:

- Manifest and scripts: `package.json`, `composer.json` or the project's equivalent.
- Stack candidate: screens (`page.*`, views, `resources/js`, a SPA entry) suggest `ui`; endpoints (`route.*` handlers, `@Controller`, `routes/api.php`, Express routers) suggest `api`; both suggest `fullstack`. Keep it for the stack question in step 2.
- Technology per surface, from the manifest: `next`, `nest` (`@nestjs/core`), `express`, `fastify`, `laravel` (`laravel/framework`), `php`, ... Keep it for step 2.
- Framework. For Next.js, every `app/` folder with `page.*` or `route.*` files becomes an `entries` source with the `next-app-router` extractor; pick a glob that skips public marketing pages only when the user says so later. For other backends, a `regex` source over the route files with `"kind": "api-endpoint"` (`config.md`, Tests).
- An API the app calls outside its own process: an API base URL in `.env.example`. Never read a folder next to this project to learn more, even when one exists: CI checks out this repository alone, and another repository is never an `entries` source (`${RUNBOOKS_PLUGIN_ROOT}/docs/adr/0005-upstream-api-in-another-repo-is-a-contract.md`). An API that is a folder of this repository (a monorepo: `apps/api`, `services/api`) is an `entries` source with `root` set to that folder, and, when the stack has `api`, its tests become `tests.api` with the same `root`. Keep where the API lives for step 2.
- Test libraries already installed, per surface: `@playwright/test` with a `playwright.config.*` (its `testDir`), `cypress` with a `cypress.config.*` (its `specPattern`), `jest`, `vitest`, `supertest`, `phpunit/phpunit` (`phpunit.xml`), `pestphp/pest`. Their folders are candidates for `tests.<surface>.dir`. Keep the result for step 2.
- A UI tests repository, when the stack candidate has `ui`: whether this repository has no UI test library (no `@playwright/test`, no `cypress`), and an existing config's `tests.ui.root` outside the project. Keep both for the question in step 2. Do not look for the other repository: setup reads it only after the user names it (`${RUNBOOKS_PLUGIN_ROOT}/docs/adr/0007-ui-tests-may-live-in-another-repo.md`).
- Upstream API, when the stack has `ui`: where the app reads its URL, from the keys of `.env.example` that end in `API_URL` or `API_BASE_URL` (for `upstream.urlEnv`); whether the upstream API runs in the app's own process (Next.js route handlers, Laravel with Blade or Inertia), which needs no `upstream` block; and request interception already in the tests (`page.route`, `cy.intercept`, `msw`). An existing config's `upstream`.
- Existing tests of the `api` surface: two or three, to fill the API scripts checklist in step 3 (isolation, data, auth, requests, fakes).
- Package manager: from the lockfile (`pnpm-lock.yaml`, `yarn.lock`, `bun.lockb`, else npm).
- UI text: i18n message files (`messages/*.json`, `locales/**`), default locale first.
- Integration branch: `develop` when `git rev-parse --verify origin/develop` succeeds, otherwise the default branch from `git symbolic-ref refs/remotes/origin/HEAD`. `git.protected` lists the default branch and the integration branch.
- Commit message convention: a commitlint config when present; otherwise the prefix pattern of `git log -20 --format=%s`. Write `git.messageFormat` with a `{summary}` placeholder in that pattern.
- Codex models: when the active host is Codex, perform the local model discovery and task routing in `references/runtime.md`, "Codex setup model selection", before preparing the model block. Keep the supported IDs, source, proposed rows and reasons for the setup summary.
- Tools: `node --version` (needs 18+); existing MCP config servers; whether `mcp__claude-in-chrome__*` tools exist in this session.
- Design reference, for the design question in step 2: a design server in MCP config (Figma, Penpot, Sketch); design links in the README, docs and code (`figma.com/design/`, `figma.com/file/`, `xd.adobe.com/view/`, `claude.ai/design`); folders of exported designs (`design/`, `designs/`, `mockups/`, images named after screens); `.fig`, `.xd`, `.sketch` or `.pen` files. An existing config's `design`.
- Agents file: whether `AGENTS.md` and `CLAUDE.md` exist and whether one is a symlink to the other (`readlink`). On Codex, plan to create `AGENTS.md` when absent even if `CLAUDE.md` exists.
- An existing config: its `stack`, and `paths.e2e`, which step 3 migrates to `tests.ui.dir`. Also what ADR 0005 moves out, for step 3: an `entries` source or a `tests.api.root` outside the project root, a `slices` glob that starts with `../`, `upstream.root`, and `app.start`, `upstream.start` or `data.seedHint` commands that `cd` into a folder next to this one. `runbooks.mjs entries` prints a warning for each of the first four. A project set up before the plugin was renamed from `runbook` to `runbooks` has `docs/runbooks/runbook.config.json` instead; read that one, and step 3 migrates it.
- Slices: one slice per top-level feature folder of the UI routes, named after the folder, plus the matching API folders when the API is a folder of this repository. Without UI routes (a `backend` candidate), one slice per feature folder of the endpoints, named after it, merging the same feature across route prefixes (`admin/internal/invoices/**`, `admin/partner/invoices/**` and `v1/invoices/**` form the slice `invoices`). Endpoints above any feature folder (`GET /`, `GET /v1`, `GET /admin/me`) stay without a slice; list them in step 4.

- Role signals, always, without asking: the existing `accounts` keys, the `roles` lists of the runbooks and their `As:` lines, and whether a role enum, guard or policy file exists in this repository. Step 2 bases its "Track roles?" recommendation on them.
- Role sources, the full scan, run only after a yes to "Track roles?" in step 2, at the start of its follow-up round, and only inside this repository (never a folder next to the project, ADR 0005):
  - the code: role enums and constants, guards, middleware, policies, permission helpers, seeds and i18n role labels. A `backend` stack skips the sources that exist only in screens;
  - `upstream.schema`, when set: `securitySchemes` scopes, per-operation `security`, documented 403 responses and `x-` role extensions;
  - the signals above, read in full.

  For each role keep its name (kebab-case), where it came from (`file:line`, `contract: <what>`), the actions the sources tie to each `capability/feature`, and how sure the source is: `code`, `contract` or `guess`. Details of the registry: `${RUNBOOKS_PLUGIN_ROOT}/skills/runbooks/references/config.md`, Roles.

Done when every key in `config.md` has a detected value or sits on the question list for step 2.

## 2. Ask the open questions

Ask with `AskUserQuestion`, each question with your recommended value. `AskUserQuestion` takes four questions per call, so ask in rounds. When detection found both screens and endpoints, ask the stack alone first, because it decides the rest. When it found only one of them, the stack is settled enough to ask together with the questions it leads to: one call with the stack, the tech, the framework and its install, and `language` when there is room; the remaining questions follow in the next round.

**Stack, always asked:** `stack` (`frontend`, `backend`, `fullstack`), recommending the detected candidate. When the answer adds `api` to an existing `ui` project, say that endpoint coverage will drop on the next `/runbooks:coverage`, because endpoints then count only through `api` runbooks (`references/coverage.md`, By surface).

**Track roles, right after the stack, for every stack:** ask "Track roles?", recommending no when the role signals of step 1 found nothing, and yes otherwise. It joins the round that asks the stack when that round has room, and otherwise opens the next round. When the existing config already has `roles.enabled` true, ask nothing and skip the scan, the `roles.json` write and `enable-roles`: running setup again leaves `roles.json` and the runbooks alone, because it would overwrite permissions set with `/runbooks:permissions:manage` and re-add `roles-enabled` reviews that `/runbooks:update` cleared. The only role change is step 3's addition of `accounts` keys that are not yet roles. On a no, `roles.enabled` stays false, the role questions below are skipped and nothing else about roles changes. On a yes, run the full scan, then ask in the round after it:

1. Show a table of the roles the scan found, with the `found` source of each, and ask with `AskUserQuestion`, multi-select, which are right. The user adds roles by name under "Other". `anonymous` is built in and is not listed.
2. Show the matrix the scanner deduced, one row per role and `capability/feature` key with its actions, each entry marked `code`, `contract` or `guess`. Ask whether to accept it or leave it for `/runbooks:permissions:manage`. Leaving it writes every role with an empty `permissions`.

**Design reference, right after the stack (and the roles question), when it has `ui`:** ask whether the project has a design system the screens follow. Options: Figma, Claude Design, Adobe XD, Local files, recommending what detection found. The question names what detection found, or says it found nothing, and says the user can answer "none" or name another tool (Penpot, Sketch, Framer, ...) under "Other". With an existing `design`, recommend keeping it.

Then offer to connect it, in the next round:

- **Figma.** When MCP config already has a Figma server, use it. Otherwise ask which server to add, from `config.md`, Design: the remote server (recommended), the desktop server, the Framelink package, or exported files in the repository, which continue as Local files with `system: figma`. Then ask for the Figma file the screens come from, as a link typed under "Other", for `design.url`; the user may skip it.
- **Claude Design.** When the session has an Artifact tool, use it and ask for the design's optional link in `design.url`, with `system: claude-design`. If that tool reports an authentication error on Claude Code, explain its `/login` flow. Without an Artifact tool (including Codex sessions without that integration), offer exported images/PDFs already in the repository or ask for their location; continue as Local files with `system: files` and `design.files` set to the selected path/glob. Use supplied exports without asking for them again. If no export is available, let the user choose another source or no design reference. Do not suggest `/login` as a way to add a missing tool to Codex.
- **Adobe XD.** Adobe XD has no MCP server. Say so, and offer exported artboards: File > Export > All Artboards as PNG, into a folder of the repository. Then continue as Local files with `system: adobe-xd`.
- **Local files.** Ask for the folder, recommending the one detection found, and write a glob of its images and PDFs to `design.files`.
- **Another tool.** Ask whether it has an MCP server or a package that runs one. When it has, ask for its command or URL, and the env var names of any token it needs, never the values; it goes into MCP config under the tool's name, with `system: other`, `name` and `mcp`. When it has none, offer exported files, as Local files with `system: other`.
- **None.** `design` stays `null`.

**Where the UI tests live, before the `ui` framework, when the stack has `ui`:** this repository or a UI tests repository. Recommend this repository when detection found a UI test library here, and keep the existing answer when the config has `tests.ui.root` outside the project. The question text says that the runbooks, the fixtures and the coverage stay in this repository, and that only the scripts and the upstream server copy go to the other one (ADR 0007). When the answer is a UI tests repository:

1. Ask for its path relative to this project's root, recommending `../<this folder's name>-e2e` (`../project-001-e2e` for `project-001`), with the existing `tests.ui.root` first when there is one. The user types another path under "Other". Write it as given, relative: an absolute path works only on this machine.
2. Check the folder: it exists, and `git -C <path> rev-parse --show-toplevel` prints a repository other than this one. When it does not exist, say that every developer clones the UI tests repository at that path, and ask whether to keep the path and set up `tests.ui` later or to type another one. When it is this repository, it is a folder of this project: write it as `tests.ui.root` and go on as for this repository.
3. Run the test library detection of step 1 in that folder only: its manifest, its `playwright.config.*` or `cypress.config.*`, its lockfile for the package manager, and two or three of its tests for the conventions `to-test` follows. The framework, `dir` and `command` questions below use what it found, and `dir` is relative to that folder.

**Per surface the stack allows:**

- `tech`, recommending the detected one.
- `framework`, recommending what is installed; when nothing is: `ui` → Playwright; `nest`, `express`, `fastify` → Jest with supertest; another Node or Vite project → Vitest; `laravel` → PHPUnit (Pest when `pestphp/pest` is installed); plain `php` → PHPUnit. For `ui`, offer also "none": the project wants no UI test scripts, and `tests.ui` stays out of the config.
- When the chosen framework is not installed: install now (recommended) or later. With a UI tests repository, the installer runs in that folder, with its package manager. Now: run its installer by package manager (`npm init playwright@latest -- --quiet --browser=chromium` or `pnpm create playwright` / `yarn create playwright` / `bun create playwright` with the same flags; `npm i -D cypress`; `npm i -D jest jest-junit supertest`; `npm i -D vitest`; `composer require --dev phpunit/phpunit` or `pestphp/pest`), then read `dir` from the config it created. Later: write the `tests.<surface>` block anyway and list the command in step 6. An `api` surface cannot run without it.
- `dir` and `command` come from detection and `config.md` (Tests, JUnit flags by framework). Ask only when detection leaves them open. Jest needs `jest-junit` for the JUnit report; offer to add it.
- `tests.api.baseUrl` only when the chosen `api` framework calls a running server (Playwright `request`, `cy.request`, supertest against a URL).

**Where the upstream API lives, right after the `ui` framework, when the stack has `ui` and the app calls an API outside its own process:** another repository (recommended when no folder of this repository holds endpoints), a folder of this repository (recommended when detection found one), or a third party. The question text says that the API's endpoints count in this project's coverage only when they are a folder of it: an API in another repository has its own runbooks install, which covers its endpoints through `api` runbooks, and the runbooks here list the operations their screens reach in `calls` (ADR 0005). Do not ask whether that repository has runbooks: the answer changes nothing here.

**Upstream mode, right after that question:** ask it only when the upstream API runs outside the app's own process (another repository, a remote URL, a third party). When it runs inside, ask nothing and write no `upstream` block, which means `live`. Options: `live`, `mocked`. Recommend, in this order:

- `mocked` when the project's tests already intercept requests (`page.route`, `cy.intercept`, `msw`);
- `live` when `upstream.baseUrl` answers now (one `curl -s -o /dev/null -w '%{http_code}' <baseUrl>`);
- `mocked` otherwise.

With an existing `upstream.mode`, recommend keeping it. The question text explains both modes in one line each (`${RUNBOOKS_PLUGIN_ROOT}/skills/runbooks/references/upstream.md`, Modes). When the answer is `mocked` and the API is a folder of this repository, the question text also says that its endpoints then count as covered only through `live` runbooks, because a mocked runbook covers no endpoint (`${RUNBOOKS_PLUGIN_ROOT}/docs/adr/0004-mocked-runbooks-never-cover-endpoints.md`), so endpoint coverage drops on the next `/runbooks:coverage`. When the project has no `tests.ui`, the question text also warns that no automated run checks the fixtures, and that only `runbooks.mjs fixtures` with a schema, or `list --affected`, notices an API change.

Then ask the keys of the block, in the next round:

- `upstream.urlEnv`, recommending the key found in `.env.example`. Required for `mocked`.
- `upstream.baseUrl`, the upstream API's URL, recommending the value detection found.
- `upstream.start`, the commands that start the API, shown when `upstream.baseUrl` does not answer. For an API in another repository, write a hint that names that repository and its command (`in cheap-courier-api: yarn dev`), never a `cd` into a folder next to this one.
- `upstream.schema`, when the API lives in another repository or is a third party: the path where this repository keeps the OpenAPI 3 JSON document the API publishes, recommending `docs/runbooks/_contract/openapi.json`. Bringing a new version of that file into this repository is the project's CI, not the plugin's (`references/upstream.md`, Another repository). When the API publishes none, say that nothing here notices an API change before a `live` run, and leave `schema` null. When the API is a folder of this repository, ask it only when detection found a local OpenAPI 3 JSON file.
- `upstream.redactHeaders` and `upstream.redactBodyKeys`, only when detection left them open. The user may skip them.

Keys not asked keep their defaults from `config.md`, Upstream.

**Then, only for keys detection could not settle:**

- `language` for runbook prose.
- The `commits` policy for `runbooks` and `setup`, one question each, with three options: Ask before committing (`ask`, recommended), Commit automatically (`auto`) and Never commit (`never`: the command neither commits nor asks).
- When the stack has `ui`: `app.baseUrl` and `app.start`; `accounts` (role names and the env var names holding each email and password; ask for names only); `mcp.secretsFile`, when it is not `.env.local`; whether to add the two Playwright MCP servers to MCP config.
- When the stack has `ui`: "Record a proof in every run?" (`run.prove`), with the options "No (Recommended)" and "Yes". The question text says that a proof records only in modes `script` and `chrome`, and that `--no-prove` turns it off for one run. Ask it in the same round as the other questions of this list, and open a new round only when no round has room. With `run.prove` already in the config, recommend that value instead of "No". A config with no `run` key asks it once on a re-run: it is not added silently the way missing model rows are, because the answer is the user's choice, not a default the plugin owns.

A `backend` stack skips every browser question, including the proof question, and writes no `run` block.

## 3. Write

| Target | Source |
|---|---|
| `docs/runbooks/runbooks.config.json` | `${RUNBOOKS_PLUGIN_ROOT}/templates/runbooks.config.json` filled with steps 1 and 2 |
| `docs/runbooks/README.md` | `${RUNBOOKS_PLUGIN_ROOT}/templates/readme.md` |
| `docs/runbooks/_runs/.gitignore` | two lines, `*` and `!.gitignore`: the folder is tracked, the reports in it stay local |
| `docs/runbooks/_coverage/.gitignore` | two lines, `*` and `!.gitignore`: the folder is tracked, the reports in it stay local |
| `.gitignore` | add `.runbooks/` when missing |
| agents block | `${RUNBOOKS_PLUGIN_ROOT}/templates/agents-block.md`, with `${RUNBOOKS_PLUGIN_ROOT}/templates/api-practices.md` filled in when the stack has `api` |
| `docs/runbooks/roles.json` (only when the config did not already have `roles.enabled` true; with tracking already on, only the additions of the Roles bullet) | the roles the user confirmed in step 2, with `description`, `found`, `permissions` and `origins`, `"version": 1` (`config.md`, Roles) |
| active model block (only when absent) | On Claude, copy `models --runtime claude --defaults --json` without a separate model question. On Codex, write the locally selected table from step 1, following `runtime.md`, "Codex setup model selection"; the CLI defaults provide row keys and compatibility fallbacks only. Include the selection and reasons in the summary |
| MCP config (when approved and the stack has `ui`) | `${RUNBOOKS_PLUGIN_ROOT}/templates/mcp-servers.json`, plus the design server from step 2 (`${RUNBOOKS_PLUGIN_ROOT}/templates/design-servers.json` for Figma) |

- Models on a Codex re-run: rediscover available models and follow `runtime.md`, "Codex setup model selection". Compare existing rows with the locally selected table, including old `inline`/`inherit` rows even when `models --diff` reports no differences. Show proposed changes with the setup diff. Preserve explicit model choices unless the user approves replacing them.
- Models on a Claude re-run: when the active model block already exists, run `node "${RUNBOOKS_PLUGIN_ROOT}/scripts/runbooks.mjs" models --runtime "${RUNBOOKS_RUNTIME}" --diff --json`. It prints `{ missing, differing }`. Add every row of `missing` with its default, without asking. When `differing` is empty, say nothing about models. Otherwise print `differing` as a table (key, value in the config, current default) and ask with `AskUserQuestion`, multi-select, in rounds of four rows, which rows take the default. The rows the user does not pick keep their value.
- Rename from `runbook`: when step 1 found `docs/runbooks/runbook.config.json`, move it with `git mv` to `runbooks.config.json`. In the config, `paths.evidence` `.runbook/evidence` becomes `.runbooks/evidence`, and `mcp.headless`/`mcp.headed` `runbook-playwright`/`runbook-playwright-headed` become `runbooks-playwright`/`runbooks-playwright-headed`. Rename those two servers in MCP config too, replace `.runbook/` with `.runbooks/` in the root `.gitignore`, replace the `<!-- runbook:start -->` and `<!-- runbook:end -->` markers with the new ones, and on Claude replace `runbook@<marketplace>` with `runbooks@<marketplace>` in `enabledPlugins`; on Codex migrate the matching project `[plugins."..."]` key only if present. Move a local `.runbook/` folder to `.runbooks/`.
- Config: write `stack` and one `tests.<surface>` block per surface that has a framework, with `tests.ui.root` for a UI tests repository. Drop `paths.e2e`; its value moves to `tests.ui.dir` when there is no `tests.ui` yet. Keep the existing `viewports`: `create` writes them. Write `design` from step 2, or keep the existing one when the user kept it.
- Run: when step 2 asked the proof question, write `run: { prove: <answer> }`. In a `backend` stack write no `run` block, because the loader rejects `run.prove` there (`config.md`, the `run.prove` row).
- Upstream: when step 2 asked the mode, write the `upstream` block with the answers and leave the other keys out so they keep their defaults (`config.md`, Upstream). Keep the existing block's keys that the user kept. Drop `upstream.root`, which no command reads any more. In a `backend` stack the block is a config error, so write none.
- Another repository (ADR 0005): when step 1 found an `entries` source whose `root` is outside the project, run `node "${RUNBOOKS_PLUGIN_ROOT}/scripts/runbooks.mjs" move-to-calls --source <index>` while that folder is still there, or `move-to-calls` without `--source` once the source is gone from the config. It is a dry run: show its table, the entry coverage before and after, and the orphans it leaves for `/runbooks:update`, and ask whether to apply. On a yes, remove the source and the `slices` globs that start with `../` from the config, run the same command with `--write` (before removing the source when it used `--source`), and add the runbooks it lists to the write list. Show `app.start`, `upstream.start` and `data.seedHint` commands that `cd` into a folder next to this one, and offer to rewrite them as `upstream.start` hints or drop them. A `tests.api.root` outside the project stays for now and warns; say that it becomes a config error in runbooks 2.0 and that a `fullstack` stack spans one repository. A `tests.ui.root` outside the project is a UI tests repository, which ADR 0007 allows.
- UI tests repository (ADR 0007): the only file setup writes there is the upstream server copy below, besides what an installer approved in step 2 created. Keep a second write list for that repository, and before the first write run `git -C <tests.ui.root> status --porcelain` and keep its list, as at the start of this command. Every other target of the table stays in this repository.
- Upstream server: copy whenever the config has an `upstream` block, without asking whether runbooks will be mocked. `run`, `to-test` and the team all start this copy, and `run` stops when it is missing, so a project whose first mocked runbook comes later already has it. Copy `${RUNBOOKS_PLUGIN_ROOT}/scripts/upstream-server.mjs` to `<tests.ui.dir>/runbooks-upstream.mjs`, or without `tests.ui` to `<paths.runbooks>/runbooks-upstream.mjs`, and write that path to `upstream.serverFile`. With `tests.ui.root`, the copy goes to `<tests.ui.root>/<tests.ui.dir>/runbooks-upstream.mjs`, and `upstream.serverFile` holds that path relative to this project (`../project-001-e2e/tests/runbooks-upstream.mjs`). When the file exists, show its diff first; running `setup` again is how the copy is refreshed.
- UI server: for every stack, once the config is written, run `node "${RUNBOOKS_PLUGIN_ROOT}/scripts/runbooks.mjs" ui-copy --write`. It writes `<paths.runbooks>/runbooks-ui.mjs`, a file generated from the plugin's UI server that `npm run runbooks:ui` and `/runbooks:ui` start, and prints `added`, `replaced` or `unchanged` with its path. Do not show a diff and do not ask: the file is generated, and running `setup` again is how it is refreshed. The copy joins this repository's write list, also with a UI tests repository, because the UI reads this repository's runbooks (`${RUNBOOKS_PLUGIN_ROOT}/docs/adr/0013-the-ui-runs-from-a-generated-copy-in-the-project.md`).
- npm scripts: once the config is written, because the command reads `paths.runbooks` and `upstream.serverFile` from it, run `node "${RUNBOOKS_PLUGIN_ROOT}/scripts/runbooks.mjs" package-script`. It prints one line for `runbooks:ui` and, when `upstream.serverFile` is set, one for `runbooks:upstream`. `unchanged`: nothing to do. `missing`: run it again with `--write`, which adds the missing scripts and leaves a differing one alone. `differs`: show the line and ask with `AskUserQuestion` whether to replace that script, and on a yes run `--write --replace --only <name>` with the script's name, once per script the user approved, so a script the user kept stays as it is. `no package.json`: write nothing and keep the lines for the summary. `package.json` joins this repository's write list. Both scripts run their copy with no flags, so they take every value from the config.
- Framework start: only when `tests.ui` exists. Do not edit the framework config. Show how the framework starts the copy, with the app's `upstream.urlEnv` set to `http://127.0.0.1:<upstream.port>`. With `tests.ui.root` in a UI tests repository, the framework runs there, so the paths in its command are relative to that folder: the copy is `<tests.ui.dir>/runbooks-upstream.mjs`, and the fixtures stay in this repository, at `<path from tests.ui.root to this project>/<upstream.fixtures>` (`../project-001/docs/runbooks/_fixtures`):
  - Playwright: a `webServer` entry whose `command` is `node <tests.ui.dir>/runbooks-upstream.mjs --fixtures <upstream.fixtures> --port <upstream.port>`, whose `url` is `http://127.0.0.1:<upstream.port>/__runbooks/state`, and with `reuseExistingServer: !process.env.CI`, because `/runbooks:run` and `/runbooks:to-test` may already have started the server on that port.
  - Cypress: a child process started in `setupNodeEvents` with the same command.
  - When `upstream.baseUrl` is set, add `--mode live --target <upstream.baseUrl>` to the command, so tests that never select reach the live API through the server. Add `--redact <upstream.redactHeaders>` when the list is not empty, and `--redact-body <upstream.redactBodyKeys>` when that list is not empty. The server prints `runbooks-upstream listening on http://127.0.0.1:<port>`.
  - The server holds one state for every client, so every test suite whose app points at it runs with one worker, in CI too: Playwright `workers: 1` for that project or job, while Cypress already runs specs one at a time. Mocked scripts post `{ runbook, mode: 'mocked', step }` in `beforeEach` and `{ runbook: null, mode: 'live' }` in `afterAll`; live `ui` scripts post nothing (`references/upstream.md`, "Scripts").
- Agents block: when one of `AGENTS.md` and `CLAUDE.md` is a symlink to the other, write once to the real file. Otherwise, on Codex use `AGENTS.md` and create it when absent; on Claude prefer `AGENTS.md` when it exists, else `CLAUDE.md`. For a dangling `AGENTS.md` symlink create its target. Preserve unrelated content. Replace the text between `<!-- runbooks:start -->` and `<!-- runbooks:end -->` when the markers exist; otherwise append the block at the end of the file.
- API scripts checklist: when the stack has `api`, replace the `<!-- api-scripts: ... -->` line of the block with `api-practices.md`, every placeholder filled with what this project does, citing the helper and its path, from the tests read in step 1. Keep its Roles bullet only when role tracking is on. When the project has no `api` tests yet, fill it with the usual practice of the chosen `tech` and `framework` and say so in the summary. Without `api`, delete the line. Cover how scripts are written only; the project's own conventions for backend code are not this block's business.
- Roles, only when the user said yes in this run and the config did not already have `roles.enabled` true, write in this order and stop at the first failure. With tracking already on, do none of this except the `accounts` rule of item 1, as additions to `roles.json` shown in its diff; `enable-roles` does not run:
  1. `roles.json` and the config with `roles.enabled` true. Each role gets the `found` sources and the `origins` of the matrix entries it kept. Make every key of `accounts` a registered role: a key that is not one is added to `roles.json` with `found: ["accounts"]` and an empty `permissions`, because the loader rejects an `accounts` key that is not a role. `accounts.anonymous` is removed from the config, because `anonymous` has no session; list it in the summary of step 4.
  2. Run `node "${RUNBOOKS_PLUGIN_ROOT}/scripts/runbooks.mjs" enable-roles` as a dry run. It refuses while tracking is off, which is why the config comes first. Show what it would do: the runbooks that get `roles: all` (the old `roles` list is replaced) and a `review` entry with `roles-enabled`. Ask whether to apply.
  3. On a yes, run it again with `--write` and add the changed runbooks to the write list. The user then runs `/runbooks:update` on each to write the per-role Expected lines (`format.md`, Roles). On a no, tracking stays on and the runbooks stay as they are, which `list` reports as problems until `enable-roles --write` runs.

  The config goes into the `setup` commit. `roles.json` and the runbook edits go into the `runbooks` commit (`commits.md`).
- Test command: when `tests.<surface>.command` is set and the framework is installed, run it once in `tests.<surface>.root` (default the project root) with `{files}` set to one existing test of that surface (or an empty run when there is none) and `{junit}` set to the absolute path of `.runbooks/junit/setup.xml` in this project, and confirm the file appears. Fix the command until it does.
- Design server: merge the chosen server into the active MCP config under the name `figma` (`mcpServers` JSON on Claude, `[mcp_servers.figma]` TOML on Codex), or the other tool's server under its name, and set `design.mcp` to that name. For Framelink, replace `<version>` with what `npm view figma-developer-mcp version` prints. A token stays in the user's environment: Claude JSON holds `${NAME}`; Codex stdio uses `env_vars` and HTTP bearer auth uses `bearer_token_env_var`. Do not put `${NAME}` into TOML expecting expansion.
- MCP config: merge the two servers into `mcpServers` on Claude or the corresponding `mcp_servers` tables on Codex, keeping every existing server and unrelated setting. Replace `<mcp.secretsFile>` and `<paths.evidence>`. Confirm the secrets file is ignored with `git check-ignore -q <file>`; when it is not, stop and tell the user, because the MCP server would read a tracked file.
- Report folders: when `git ls-files <paths.runbooks>/_runs <paths.runbooks>/_coverage` lists anything besides the two `.gitignore` files (reports, `.gitkeep` or `_runs/output.*` from an older setup), show the list and offer `git rm -r --cached --quiet -- <files>`. The files stay on disk; the removal goes into the setup commit.
- Summary files: when `<paths.runbooks>/runs.json`, `runs.html`, `coverage.json` or `coverage.html` exist, delete them from disk, and remove the lines `/<paths.runbooks>/runs.*` and `/<paths.runbooks>/coverage.*` from the root `.gitignore`. Git ignores the files, so nothing is staged for them; the `.gitignore` change goes into the setup commit.
- Plugin registration: on Claude, when `${RUNBOOKS_PLUGIN_ROOT}` is inside this project, print `claude --plugin-dir <relative path>` and leave `.claude/settings.json` alone. For a marketplace install add its marketplace and enabled plugin entry to `.claude/settings.json`, keeping existing keys. On Codex, use the installed plugin identity to optionally add `[plugins."runbooks@<marketplace>"]` with `enabled = true` to the project's `.codex/config.toml`, preserving its MCP tables and other settings. Do not guess a marketplace from a directory name. For a local checkout, explain the local marketplace installation from the plugin README; do not register a global marketplace as part of project setup. Never write `.claude/settings.json` on the Codex path.

Then run `node "${RUNBOOKS_PLUGIN_ROOT}/scripts/runbooks.mjs" entries` and `... requirements`. Fix the config until both exit 0 and every warning is understood.

Done when every target exists, `entries` prints at least one entry per source, and no warning is left unexplained.

## 4. Show the setup

Print the summary in the conversation before any commit question:

- the files written, each marked created or updated;
- the config fixes made in step 3 so `entries` and `requirements` exit 0, one line each, and the warnings left with their explanation;
- the entry count per source and per slice, and the endpoints left without a slice;
- the stack and, per surface, the tech, framework, dir and command, with the test command check from step 3;
- with a UI tests repository: `tests.ui.root`, the files written there, and that `scripts` paths in the runbooks start with that root;
- the design reference: the system, how it is read (the server name, the files glob, or the Artifact tool) and `design.url`;
- `run.prove`: whether every run records a proof, and that `--prove` and `--no-prove` override it for one run. Say nothing in a `backend` stack;
- the upstream mode and the URL env var (`upstream.urlEnv`), or that no `upstream` block was written and the runbooks stay `live`;
- the UI copy's path and its `ui-copy` status, and that `npm run runbooks:ui` opens the page that `/runbooks:ui` opens (or the `node` line `package-script` printed when there is no `package.json`);
- when the server was copied: its path (`upstream.serverFile`), that `npm run runbooks:upstream` starts it from the config (or the `node` line `package-script` printed when there is no `package.json`), and how the framework starts it. Say nothing about a copy when none was made;
- when the stack now has `api` and had not before: endpoint coverage drops on the next `/runbooks:coverage`, and why;
- when the user turned role tracking on: an `accounts.anonymous` entry removed, if any; the roles registered and the matrix entries marked `guess`, how many runbooks got `roles: all` and a `review` with `roles-enabled`, and that `/runbooks:list --review` lists them; offer it. Say that `/runbooks:update <id>` writes the per-role lines and clears the review;
- when step 3 moved ids to `calls`: the runbooks changed, the entry coverage before and after from `move-to-calls`, and that the API's own install now owns the coverage of its endpoints.

## 5. Commit

Commit by the `setup` policy, and `roles.json` and the runbooks changed by `enable-roles` or `move-to-calls` by the `runbooks` policy. The files written in the UI tests repository get a commit of their own there, by the `setup` policy (`commits.md`, UI tests repository). Ask an `ask` question only after the summary from step 4 is on screen; the question names the files and the message and does not repeat the summary.

## 6. Close

Tell the user:

- the commit outcome: the short sha, or the paths left uncommitted, for each repository;
- with a UI tests repository: every developer clones it at `tests.ui.root`, relative to this project. Its CI checks out this repository too, at the same relative path, when it runs mocked scripts, because the fixtures stay here; the plugin writes no CI file;
- tools missing, each with its install command (Node 18+, `npx @playwright/mcp@0.0.83 --help` to pre-fetch the MCP server when the stack has `ui`, the install command from step 2 of each framework left for later);
- what needs a restart: new MCP servers need the host's reconnect/restart flow; Codex project TOML requires a trusted project and a new session;
- what the selected design source needs before its first use: Figma remote authentication through the host's MCP flow (`/mcp` on Claude, `codex mcp login figma` on Codex when configured as `figma`); the Figma desktop app open with its MCP server on for the desktop server; `FIGMA_API_KEY` in the MCP process environment for Framelink. Mention Claude `/login` only for an available Artifact integration reporting an authentication error on Claude Code. Exported local files need neither login nor a design server;
- when the config sets `upstream.schema` for an API in another repository: the two CI jobs the project needs and the plugin does not write, one that brings each new version of the API's OpenAPI document into `upstream.schema` and opens a pull request, and one that runs `runbooks.mjs contract --strict` (`${RUNBOOKS_PLUGIN_ROOT}/skills/runbooks/references/upstream.md`, Contract).

Install nothing without asking; the only installs setup runs itself are the test libraries, after a yes in step 2. Offer `/runbooks:coverage` for a coverage baseline.

Done when the user has seen the summary before any commit question.

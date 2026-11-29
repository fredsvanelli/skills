# Proofs record through a generated script, not the Playwright MCP video tools

`/runbooks:prove` records a proof (`CONTEXT.md`) for a PR reviewer and the product owner, who watch it instead of running the flow. It has to be short, with no stretch where the screen sits still. `run --mode headed` drives the browser through the Playwright MCP server. Version 0.0.83 of that server, which the plugin pins, has video tools behind `--caps=devtools`: `browser_start_video`, `browser_video_chapter` and `browser_video_show_actions`. Playwright's recorder writes each frame with its real timestamp, so every second the agent spends thinking between two actions becomes a second of frozen video. A ten-step runbook comes out at three to five minutes, most of it still.

So `prove --mode headed` does not use the MCP server. The agent writes a temporary Playwright script, as mode `script` does. The script runs with `headless: false`, `slowMo` and `recordVideo`, and shows a caption with each step's title and Expected before the step. No agent acts while the script records, so the video has no idle stretch. `prove --mode chrome` uses the Claude in Chrome `gif_creator`, which captures frames around actions only, for the same reason.

## Considered Options

- **MCP video tools, then cut the idle stretches with ffmpeg.** Rejected. It needs ffmpeg on the machine, a new dependency for a plugin that has none. Nobody confirmed that the ffmpeg bundled with Playwright has the filters the cut needs.
- **MCP video tools as they are, with chapter cards.** Rejected: the frozen stretches stay, which is the failure the user named.
- **Replay a recording of the agent's actions (`browser_start_recording` returns Playwright code).** Rejected: the flow runs twice against the app, and a live runbook would create its data twice.

## Consequences

- `prove --mode headed` needs Playwright in the project's manifest and Node 20.12+, as mode `script` does. A project without it can only use `chrome`.
- `prove --mode headed` and `run --mode headed` share a name but not an executor. The report's `mode` is `script`, and `help` says so.
- A script mistake (a wrong selector) means running the script again, which creates the test data again, as in mode `script`.
- A headed browser needs a display. On SSH, in CI or in a cloud sandbox, `prove --mode headed` stops before the first step and offers `chrome`.
- When a later Playwright MCP can drop idle time from its video, this decision is worth revisiting: the agent could then adapt to the page while it records.
- 2026-11-29: `prove` now records headless by default, so a missing display stops only `--mode headed`, and `run --prove` records through the same script.

# Runbooks UI: proof gallery (short design)

Date: 2026-11-27. Branch: `feat/runbooks-prove` (the PR for `prove` is not open yet, so this goes in the same PR). No tracker issue: the repo has no `.pmkit/config.yaml`.

Prototype (approved): `.superpowers/brainstorm/81610-1795832742/content/proof-gallery.html` (not committed).

## Intent

The "Latest proof" block on the runbook page shows every pass of the proof as a full-size player stacked one under the other. With several passes (roles, viewports, cases) the page turns into a long column of videos. The PR reviewer and the PO need to see at a glance which passes were recorded and pick one to watch.

## Goals

- A responsive gallery of thumbnails, up to 4 per row: 4 on wide screens, 3 up to 1024px, 2 up to 720px, 1 up to 420px.
- Under each thumb, its title (the proof's label, the file name without extension, as today), larger than the meta text, left-aligned.
- Over each thumb, bottom right, a duration pill like YouTube's (`m:ss`).
- In the middle of each thumb, a flat play button (dark circle, white triangle, no shadow; accent color on hover and focus).
- Clicking a thumb reveals the main player above the gallery: full width of the block, responsive, flat, no border radius, max height 70vh (a phone recording does not run past the screen). The player starts playing. Under it: the title and a "Close" button. Clicking another thumb swaps what the player shows.
- One proof only (the `video` file of a one-pass run): the same gallery with one thumb. No special case.

## Non-goals

- No server-side thumbnails or durations (no ffmpeg, the plugin has no runtime deps).
- No change to `proofOf`, the report, `/media`, or `prove`.
- No remembered selection across reloads, no playlist, autoplay of the next pass, or keyboard shortcuts beyond native button focus.

## Decided in Interview

- The title is the file name as it is, `video` included (one-pass run). No special label rule.
- Thumbs are flat too (no radius), like the player.
- The player starts playing when it opens (the click is the user gesture, so sound is allowed).
- A GIF thumb animates in the gallery. Freezing it on its first frame would need a canvas: not worth it for the rarer `chrome` mode.
- Clicking the thumb that is already playing does nothing: it keeps playing.
- After a reload the player is closed. A link to one pass (in the URL hash) waits until someone asks for it.
- No new term in `runbooks/CONTEXT.md` (gallery, thumb and player are screen words; **Proof** is already there) and no ADR (easy to reverse).

## Calls made by the builder

- The thumb image is the frame at 0.5 s (`<src>#t=0.5`, a video with `preload="metadata"`, muted): the first frame is usually the blank page.
- A GIF has no duration the page can read without decoding it, so its pill says `GIF`. A video whose duration is not finite has no pill.
- The playing thumb gets an accent outline and loses its play button (`aria-current="true"`).
- Each thumb is a `<button>` with `aria-label="Play <label>"`.
- The `newerRun` warning and the meta line ("Run ... · Open the report") stay as they are, above the player.

## Approaches

1. **Client-only, in `templates/ui.html` (picked).** `proofPanel` renders the gallery and the hidden player; the browser reads the duration from `loadedmetadata` and the thumb frame from the media fragment `#t=0.5`. `/media` already supports Range, so only the metadata and one frame load per thumb. Smallest change, no new deps.
2. Server-side thumbnails and durations from `runbookView`. Needs ffmpeg or a WebM parser in the plugin. Ruled out: a new runtime dependency for what the browser does for free.
3. Player in a modal dialog (`<dialog>`). Ruled out: the user asked for the player to reveal above the gallery, in the page.

## Tests

- `runbooks/e2e/proof.spec.mjs` (Check step): the gallery shows one thumb per pass with its title; the video thumb's pill shows a `m:ss` duration and the GIF's shows `GIF`; the player is hidden until a thumb is clicked, then shows and plays the clicked pass; "Close" hides it; at 375px width the gallery has one column and no horizontal scroll; a one-pass proof shows one thumb. The existing seek, Range and `newerRun` checks stay.
- No unit test change: `proofOf` does not change.

## Left to the builder

Exact spacing and font sizes within the UI's existing tokens (`--panel`, `--line`, `--muted`, `--accent`, `--mono`), as in the prototype.

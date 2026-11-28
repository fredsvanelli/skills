# Proof Gallery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the stacked players of the runbook page's "Latest proof" block with a thumbnail gallery that reveals one main player above it.

**Architecture:** Client-only. `proofPanel(rb)` in `runbooks/templates/ui.html` renders a hidden stage (player + title + Close) and a gallery of `<button class="thumb">`. The browser reads each video's duration from `loadedmetadata` and shows the frame at 0.5 s through the media fragment `#t=0.5`. `proofOf`, `/media` and the report do not change.

**Tech Stack:** Plain DOM in `templates/ui.html` (the `el` and `link` helpers), CSS with the UI's tokens, `@playwright/test@1.64.1` in `runbooks/e2e`.

**Spec:** `docs/superpowers/specs/2026-11-27-runbooks-proof-gallery-design.md`. The approved prototype is `.superpowers/brainstorm/81610-1795832742/content/proof-gallery.html` (uncommitted): copy its CSS and DOM shape.

## Global Constraints

- Up to 4 thumbs per row: 4 columns by default, 3 at `max-width: 1024px`, 2 at `max-width: 720px`, 1 at `max-width: 420px`.
- Thumbs and the main player are flat: `border-radius: 0`, no border, no shadow. Thumb frame `aspect-ratio: 16 / 9`, `object-fit: cover`.
- Main player: full width of the block, `max-height: 70vh`, `object-fit: contain`, black background, `autoplay` and `controls`.
- Title under the thumb = `file.label` as is (`video` included), `font-size: 16px`, `font-weight: 600`, left-aligned, `overflow-wrap: anywhere`.
- Duration pill: bottom right of the thumb, `m:ss` (`Math.floor(s / 60)` + `:` + seconds rounded, padded to 2). GIF pill text: `GIF`. A video with a non-finite duration has no pill (`hidden`).
- Flat play button: centered dark circle (`rgb(0 0 0 / .6)`), white triangle SVG, `var(--accent)` on hover and focus; hidden on the thumb that is playing.
- Each thumb: `<button type="button" class="thumb" aria-label="Play <label>">`; the playing one has `aria-current="true"`, the others `"false"`.
- Clicking the thumb already playing does nothing. After a reload the stage is closed.
- No new runtime dependency; no change to `scripts/lib/explore.mjs`, `scripts/ui-server.mjs` or `prove`.

## Review Focus

1. A video whose duration is `Infinity` (WebM without a duration header): no pill, no `NaN:NaN`. Test: `a video without a known duration has no pill` (Task 1).
2. A long title (`editor-vip-team-desktop-...`) at 375px: wraps, no horizontal scroll. Test: the phone-width test uses a proof named `editor-vip-team-mobile-quarterly-close` (Task 1).
3. Keyboard: Tab to a thumb and Enter opens the player. Test: `a thumb opens the player from the keyboard` (Task 1).
4. Switching thumbs: one player only, showing the clicked pass. Test: inside `clicking a thumb reveals the player above the gallery` (Task 1).
5. Clicking the playing thumb again does not restart it. Test: `clicking the playing thumb keeps it playing` (Task 1).

---

### Task 1: Gallery and main player in the Latest proof block

**Files:**
- Modify: `runbooks/templates/ui.html` (CSS at lines 92-99, `proofPanel` at lines 672-692)
- Modify: `runbooks/e2e/proof.spec.mjs`
- Modify: `runbooks/CHANGELOG.md` (the 1.20.0 "Latest proof" bullet; 1.20.0 is not released yet)

**Interfaces:**
- Consumes: `rb.proof` from `runbookView`, unchanged: `{ name, run, date, result, files: [{ index, label, type: 'video'|'gif' }], newerRun }`; media URL `/media/runs/${enc(proof.name)}/${file.index}`.
- Produces (DOM the tests rely on): inside `section.proof`: `.stage` (with `hidden` until a thumb is clicked) holding `.stage video` or `.stage img`, `.stage .stage-title`, and `button.close` with text `Close`; then `ul.gallery` of `li > button.thumb`, each with `.frame` (holding `video` or `img`, `.play`, `.pill`) and `.title`.

- [ ] **Step 1: Rewrite the E2E tests for the gallery (failing)**

In `runbooks/e2e/proof.spec.mjs`, keep `beforeEach`, `report`, `open` and the `newerRun` test. Add helper `thumbs = (page) => page.locator('.proof .thumb')`. The fixture's two files are both labelled `proof` (webm first, gif second). Replace the other tests with:

```js
test('the gallery shows one thumb per pass with its title, pill and no player', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await expect(page.getByRole('heading', { name: 'Latest proof' })).toBeVisible()
  await expect(thumbs(page)).toHaveCount(2)
  await expect(thumbs(page).locator('.title')).toHaveText(['proof', 'proof'])
  await expect(thumbs(page).nth(0).locator('.pill')).toHaveText(/^\d+:\d{2}$/)
  await expect(thumbs(page).nth(1).locator('.pill')).toHaveText('GIF')
  await expect(thumbs(page).nth(0)).toHaveAttribute('aria-label', 'Play proof')
  await expect(page.locator('.proof .stage')).toBeHidden()
  await expect(page.locator('.proof .warn')).toHaveCount(0)
})

test('clicking a thumb reveals the player above the gallery', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await thumbs(page).nth(0).click()
  const stage = page.locator('.proof .stage')
  await expect(stage).toBeVisible()
  await expect(stage.locator('.stage-title')).toHaveText('proof')
  await expect(thumbs(page).nth(0)).toHaveAttribute('aria-current', 'true')
  const stageBox = await stage.boundingBox()
  const galleryBox = await page.locator('.proof .gallery').boundingBox()
  expect(stageBox.y + stageBox.height).toBeLessThanOrEqual(galleryBox.y)
  expect(await stage.locator('video').evaluate((v) => getComputedStyle(v).borderRadius)).toBe('0px')
  await thumbs(page).nth(1).click()
  await expect(stage.locator('video')).toHaveCount(0)
  await expect.poll(() => stage.locator('img').evaluate((i) => i.naturalWidth)).toBeGreaterThan(0)
  await expect(thumbs(page).nth(0)).toHaveAttribute('aria-current', 'false')
  await stage.getByRole('button', { name: 'Close' }).click()
  await expect(stage).toBeHidden()
})
```

Port the seek/Range test as `the player plays and seeks, so /media honours Range in a real browser`: click `thumbs(page).nth(0)` first, then use `page.locator('.proof .stage video')` in place of `.proof video`; the rest stays.

Add:

- `clicking the playing thumb keeps it playing`: click thumb 0, set `muted = true`, poll `currentTime > 0.3`, click thumb 0 again, assert `currentTime >= 0.3` and `paused === false`.
- `a thumb opens the player from the keyboard`: `thumbs(page).nth(0).focus()`, `page.keyboard.press('Enter')`, expect `.proof .stage` visible.
- `a video without a known duration has no pill`: `page.addInitScript(() => Object.defineProperty(HTMLMediaElement.prototype, 'duration', { get: () => Infinity }))` before `open`; wait for thumb 0's video `readyState >= 1`; expect thumb 0's `.pill` hidden and its text not to match `/NaN/`.
- `at phone width the gallery is one column and does not scroll sideways`: write a third proof (copy `proof.webm` to `${EVIDENCE}/editor-vip-team-mobile-quarterly-close.webm` and rewrite the `2026-10-02-0900` report with three `proofs`), viewport `375x667`, open, wait for 3 thumbs; all thumbs share the same `boundingBox().x`; `document.documentElement.scrollWidth <= window.innerWidth`; every thumb box within `[0, 375]`.
- `at desktop width the gallery fits up to four per row`: write five proofs the same way (copies of `proof.webm` named `p1`..`p5`), viewport `1440x900`; thumbs 0-3 share the same `y`, thumb 4 has a larger `y`.
- `a one-pass proof shows a gallery with one thumb`: rewrite the report with only `proof.webm` renamed `video.webm`; expect 1 thumb titled `video` and the stage hidden.

- [ ] **Step 2: Run the E2E tests and see them fail**

Run: `npm --prefix runbooks run e2e`
Expected: the new and ported tests FAIL (no `.thumb` in the page); `a newer run without proofs makes the page warn` passes.

- [ ] **Step 3: Implement the gallery in `runbooks/templates/ui.html`**

Replace the `.proof figure`, `figcaption`, `video, img` rules (lines 97-99) with the prototype's `.stage`, `.gallery` (with its three media queries), `.thumb`, `.frame`, `.play`, `.pill`, `.title` rules, renaming the prototype's `.stage .bar strong` to `.stage .stage-title` and its `#close` to `.close`; `.proof h4`, `.warn` and `.proof-meta` stay. Rewrite `proofPanel(rb)` with the same signature and return (`[]` or `[section]`); the warn and meta lines stay. Build the stage hidden, then one thumb per `proof.files` entry; each thumb `video` is `muted`, `preload="metadata"`, `src = <media url>#t=0.5`, and sets the pill on `loadedmetadata`. `open(file, button)` returns early when `button` is already `aria-current="true"`, otherwise swaps the stage media (`video` with `controls`, `autoplay`, `preload="metadata"`; or `img` with `alt = label`), sets the title, unhides the stage and sets `aria-current` on every thumb. Close empties the stage media, hides it and resets `aria-current`.

- [ ] **Step 4: Run the E2E and unit tests and see them pass**

Run: `npm --prefix runbooks run e2e` → all tests pass.
Run: `npm --prefix runbooks test` → 671 pass, 0 fail (no unit change expected).

- [ ] **Step 5: Update the changelog bullet**

In `runbooks/CHANGELOG.md` 1.20.0, change "It plays the newest proof and warns when a newer run has none." to "It shows the newest proof as a gallery of thumbnails, one per pass, with the duration and a play button; clicking one opens the player above the gallery. It warns when a newer run has no proof."

- [ ] **Step 6: Commit**

```bash
git add runbooks/templates/ui.html runbooks/e2e/proof.spec.mjs runbooks/CHANGELOG.md
git commit -m "feat(runbooks): show the latest proof as a thumbnail gallery"
```

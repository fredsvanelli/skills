import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createUiServer } from '../scripts/ui-server.mjs'

const FIXTURES = fileURLToPath(new URL('./fixtures', import.meta.url))
const PROJECT = fileURLToPath(new URL('../scripts/__fixtures__/project', import.meta.url))
const RUNBOOK = 'billing.issue-invoice'
const EVIDENCE = '.runbooks/evidence/2026-10-02-0900-billing.issue-invoice'

function report(root, stamp, lines, id = RUNBOOK) {
  fs.writeFileSync(path.join(root, 'docs/runbooks/_runs', `${stamp}-${id}.md`), ['---', `run: ${stamp}-${id}`, 'result: passed', ...lines, '---', '# Run', ''].join('\n'))
}

// Merges keys into the copied project's config.
function configure(root, keys) {
  const file = path.join(root, 'docs/runbooks/runbooks.config.json')
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), ...keys }))
}

// Serves a copy of the fixture project (plus its sibling api) whose newest run carries a webm and a gif proof.
test.beforeEach(async ({}, testInfo) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'runbooks-e2e-'))
  const root = path.join(tmp, 'project')
  fs.cpSync(PROJECT, root, { recursive: true })
  fs.cpSync(path.join(PROJECT, '../api'), path.join(tmp, 'api'), { recursive: true })
  fs.mkdirSync(path.join(root, EVIDENCE), { recursive: true })
  for (const file of ['proof.webm', 'proof.gif']) fs.copyFileSync(path.join(FIXTURES, file), path.join(root, EVIDENCE, file))
  report(root, '2026-10-02-0900', ['proofs:', `  - ${EVIDENCE}/proof.webm`, `  - ${EVIDENCE}/proof.gif`])
  const server = createUiServer({ root, today: () => '2026-10-20' })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  testInfo.root = root
  testInfo.base = `http://127.0.0.1:${server.address().port}`
  testInfo.cleanup = () => new Promise((resolve) => {
    server.closeAllConnections?.()
    server.close(resolve)
    fs.rmSync(tmp, { recursive: true, force: true })
  })
})
test.afterEach(async ({}, testInfo) => testInfo.cleanup?.())

const open = (page, testInfo) => page.goto(`${testInfo.base}/#/runbook/${RUNBOOK}`)
const thumbs = (page) => page.locator('.proof .thumb')
const stage = (page) => page.locator('.proof .stage')

// Replaces the newest run's proofs with copies of the fixture webm under the given names.
function videoProofs(root, names) {
  const dir = path.join(root, EVIDENCE)
  for (const name of names) fs.copyFileSync(path.join(FIXTURES, 'proof.webm'), path.join(dir, `${name}.webm`))
  report(root, '2026-10-02-0900', ['proofs:', ...names.map((name) => `  - ${EVIDENCE}/${name}.webm`)])
}

test('the gallery shows one thumb per pass with its title, pill and no player', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await expect(page.getByRole('heading', { name: 'Latest proof' })).toBeVisible()
  await expect(thumbs(page)).toHaveCount(2)
  await expect(thumbs(page).locator('.title')).toHaveText(['proof', 'proof'])
  await expect(thumbs(page).nth(0).locator('.pill')).toHaveText(/^\d+:\d{2}$/)
  await expect(thumbs(page).nth(1).locator('.pill')).toHaveText('GIF')
  await expect(thumbs(page).nth(0)).toHaveAttribute('aria-label', 'Play proof')
  // The title uses the text colour (--fg), not the page's muted .title rule.
  await expect(thumbs(page).nth(0).locator('.title')).toHaveCSS('color', 'rgb(235, 232, 225)')
  await expect(stage(page)).toBeHidden()
  await expect(page.locator('.proof .warn')).toHaveCount(0)
})

test('clicking a thumb reveals the player above the gallery', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await thumbs(page).nth(0).click()
  await expect(stage(page)).toBeVisible()
  await expect(stage(page).locator('.stage-title')).toHaveText('proof')
  await expect(thumbs(page).nth(0)).toHaveAttribute('aria-current', 'true')
  const stageBox = await stage(page).boundingBox()
  const galleryBox = await page.locator('.proof .gallery').boundingBox()
  expect(stageBox.y + stageBox.height).toBeLessThanOrEqual(galleryBox.y)
  expect(await stage(page).locator('video').evaluate((v) => getComputedStyle(v).borderRadius)).toBe('0px')
  await thumbs(page).nth(1).click()
  await expect(stage(page).locator('video')).toHaveCount(0)
  await expect.poll(() => stage(page).locator('img').evaluate((i) => i.naturalWidth)).toBeGreaterThan(0)
  await expect(thumbs(page).nth(0)).toHaveAttribute('aria-current', 'false')
  await stage(page).getByRole('button', { name: 'Close' }).click()
  await expect(stage(page)).toBeHidden()
})

test('the player plays and seeks, so /media honours Range in a real browser', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await thumbs(page).nth(0).click()
  const video = stage(page).locator('video')
  await expect.poll(() => video.evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(1)
  // A small file may be buffered whole, so ask for a range directly too.
  const src = await video.evaluate((v) => v.src)
  const ranged = await page.request.get(src, { headers: { Range: 'bytes=0-99' } })
  expect(ranged.status()).toBe(206)
  expect(ranged.headers()['content-range']).toMatch(/^bytes 0-99\//)
  await video.evaluate((v) => { v.muted = true; return v.play() })
  await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(0)
  await video.evaluate((v) => v.pause())
  const target = await video.evaluate((v) => {
    const t = Math.min(1, (Number.isFinite(v.duration) ? v.duration : 1.5) * 0.7)
    return new Promise((resolve) => {
      v.addEventListener('seeked', () => resolve(t), { once: true })
      v.currentTime = t
    })
  })
  const now = await video.evaluate((v) => v.currentTime)
  expect(Math.abs(now - target)).toBeLessThan(0.3)
})

test('clicking the playing thumb keeps it playing', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await thumbs(page).nth(0).click()
  const video = stage(page).locator('video')
  await video.evaluate((v) => { v.muted = true; return v.play() })
  await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(0.3)
  await thumbs(page).nth(0).click()
  expect(await video.evaluate((v) => v.currentTime)).toBeGreaterThanOrEqual(0.3)
  expect(await video.evaluate((v) => v.paused)).toBe(false)
})

test('a thumb opens the player from the keyboard', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await thumbs(page).nth(0).focus()
  await page.keyboard.press('Enter')
  await expect(stage(page)).toBeVisible()
})

test('a video without a known duration has no pill', async ({ page }, testInfo) => {
  await page.addInitScript(() => Object.defineProperty(HTMLMediaElement.prototype, 'duration', { get: () => Infinity }))
  await open(page, testInfo)
  await expect(thumbs(page)).toHaveCount(2)
  await expect.poll(() => thumbs(page).nth(0).locator('video').evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(1)
  await expect(thumbs(page).nth(0).locator('.pill')).toBeHidden()
  await expect(thumbs(page).nth(0).locator('.pill')).not.toHaveText(/NaN/)
})

test('a video whose duration turns finite later gets its pill then', async ({ page }, testInfo) => {
  // A WebM without a duration header reports Infinity first and the real duration on durationchange.
  await page.addInitScript(() => Object.defineProperty(HTMLMediaElement.prototype, 'duration', { get: () => window.lateDuration ?? Infinity }))
  await open(page, testInfo)
  const still = thumbs(page).nth(0).locator('video')
  await expect.poll(() => still.evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(1)
  await expect(thumbs(page).nth(0).locator('.pill')).toBeHidden()
  await still.evaluate((v) => { window.lateDuration = 65; v.dispatchEvent(new Event('durationchange')) })
  await expect(thumbs(page).nth(0).locator('.pill')).toHaveText('1:05')
})

test('a duration just under a minute rounds to the next minute', async ({ page }, testInfo) => {
  await page.addInitScript(() => Object.defineProperty(HTMLMediaElement.prototype, 'duration', { get: () => 59.7 }))
  await open(page, testInfo)
  await expect(thumbs(page).nth(0).locator('.pill')).toHaveText('1:00')
})

test('closing the player gives focus back to the thumb that opened it', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await thumbs(page).nth(1).focus()
  await page.keyboard.press('Enter')
  await stage(page).getByRole('button', { name: 'Close' }).focus()
  await page.keyboard.press('Enter')
  await expect(stage(page)).toBeHidden()
  await expect(thumbs(page).nth(1)).toBeFocused()
})

test('switching between two video thumbs plays the second one', async ({ page }, testInfo) => {
  videoProofs(testInfo.root, ['admin-desktop', 'viewer-desktop'])
  await open(page, testInfo)
  await thumbs(page).nth(0).click()
  await expect(stage(page).locator('video')).toHaveAttribute('src', /\/0$/)
  await thumbs(page).nth(1).click()
  await expect(stage(page).locator('video')).toHaveCount(1)
  await expect(stage(page).locator('video')).toHaveAttribute('src', /\/1$/)
  await expect(stage(page).locator('.stage-title')).toHaveText('viewer-desktop')
})

test('at phone width the gallery is one column and does not scroll sideways', async ({ page }, testInfo) => {
  videoProofs(testInfo.root, ['admin-desktop', 'admin-mobile', 'editor-vip-team-mobile-quarterly-close'])
  await page.setViewportSize({ width: 375, height: 667 })
  await open(page, testInfo)
  await expect(thumbs(page)).toHaveCount(3)
  const boxes = await Promise.all([0, 1, 2].map((i) => thumbs(page).nth(i).boundingBox()))
  expect(new Set(boxes.map((b) => Math.round(b.x))).size).toBe(1)
  for (const box of boxes) {
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(375)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('at desktop width the gallery fits up to four per row', async ({ page }, testInfo) => {
  videoProofs(testInfo.root, ['p1', 'p2', 'p3', 'p4', 'p5'])
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, testInfo)
  await expect(thumbs(page)).toHaveCount(5)
  const ys = await Promise.all([0, 1, 2, 3, 4].map(async (i) => Math.round((await thumbs(page).nth(i).boundingBox()).y)))
  expect(new Set(ys.slice(0, 4)).size).toBe(1)
  expect(ys[4]).toBeGreaterThan(ys[0])
})

test('a one-pass proof shows a gallery with one thumb', async ({ page }, testInfo) => {
  videoProofs(testInfo.root, ['video'])
  await open(page, testInfo)
  await expect(thumbs(page)).toHaveCount(1)
  await expect(thumbs(page).locator('.title')).toHaveText('video')
  await expect(stage(page)).toBeHidden()
})

test('a newer run without proofs makes the page warn', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await expect(page.getByRole('heading', { name: 'Latest proof' })).toBeVisible()
  await expect(page.locator('.proof .warn')).toHaveCount(0)
  report(testInfo.root, '2026-10-03-0900', [])
  await page.reload()
  await expect(page.locator('.proof .warn')).toHaveText(/A newer run exists/)
})

test('with run.prove on, a run --prove of two runbooks shows each proof on its own page', async ({ page }, testInfo) => {
  const root = testInfo.root
  configure(root, { run: { prove: true } })
  const other = 'billing.cancel-invoice'
  const evidence = `.runbooks/evidence/2026-10-02-0901-${other}`
  fs.mkdirSync(path.join(root, evidence), { recursive: true })
  fs.copyFileSync(path.join(FIXTURES, 'proof.webm'), path.join(root, evidence, 'video.webm'))
  report(root, '2026-10-02-0901', ['mode: script', 'proofs:', `  - ${evidence}/video.webm`], other)
  videoProofs(root, ['video'])
  await open(page, testInfo)
  await expect(thumbs(page)).toHaveCount(1)
  await page.goto(`${testInfo.base}/#/runbook/${other}`)
  await expect(page.getByRole('heading', { name: 'Latest proof' })).toBeVisible()
  await expect(thumbs(page)).toHaveCount(1)
  await expect(thumbs(page).locator('.title')).toHaveText('video')
})

test('a run block in a backend stack shows the config error', async ({ page }, testInfo) => {
  configure(testInfo.root, { stack: 'backend', tests: { api: { framework: 'vitest', dir: 'tests', command: 'vitest {files}' } }, run: { prove: true } })
  await page.goto(testInfo.base)
  await expect(page.locator('.error p').first()).toContainText('run applies only to ui runbooks, and a backend stack has none')
})

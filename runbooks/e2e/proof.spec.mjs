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

function report(root, stamp, lines) {
  fs.writeFileSync(path.join(root, 'docs/runbooks/_runs', `${stamp}-${RUNBOOK}.md`), ['---', `run: ${stamp}-${RUNBOOK}`, 'result: passed', ...lines, '---', '# Run', ''].join('\n'))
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

test('the proof shows a loaded video, a decoded gif and no warning', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await expect(page.getByRole('heading', { name: 'Latest proof' })).toBeVisible()
  const video = page.locator('.proof video')
  await expect.poll(() => video.evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(1)
  await expect.poll(() => page.locator('.proof img').evaluate((i) => i.naturalWidth)).toBeGreaterThan(0)
  await expect(page.locator('.proof .warn')).toHaveCount(0)
})

test('the video plays and seeks, so /media honours Range in a real browser', async ({ page }, testInfo) => {
  await open(page, testInfo)
  const video = page.locator('.proof video')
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

test('at phone width the proof does not scroll sideways', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await open(page, testInfo)
  const video = page.locator('.proof video')
  await expect.poll(() => video.evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const box = await video.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
})

test('a newer run without proofs makes the page warn', async ({ page }, testInfo) => {
  await open(page, testInfo)
  await expect(page.getByRole('heading', { name: 'Latest proof' })).toBeVisible()
  await expect(page.locator('.proof .warn')).toHaveCount(0)
  report(testInfo.root, '2026-10-03-0900', [])
  await page.reload()
  await expect(page.locator('.proof .warn')).toHaveText(/A newer run exists/)
})

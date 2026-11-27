// Rerun with: node runbooks/e2e/fixtures/make-fixtures.mjs  (rewrites proof.webm and proof.gif next to this file)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'

const here = path.dirname(new URL(import.meta.url).pathname)

// proof.webm: Playwright's own recordVideo of a page whose colour changes for about 2 seconds.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-video-'))
const browser = await chromium.launch()
const context = await browser.newContext({ recordVideo: { dir, size: { width: 320, height: 240 } }, viewport: { width: 320, height: 240 } })
const page = await context.newPage()
await page.setContent('<body style="margin:0;font:48px sans-serif"><div id="n"></div></body>')
for (let i = 0; i < 20; i++) {
  await page.evaluate((i) => { document.body.style.background = `hsl(${i * 18} 80% 60%)`; document.getElementById('n').textContent = i }, i)
  await page.waitForTimeout(100)
}
const video = page.video()
await context.close()
await video.saveAs(path.join(here, 'proof.webm'))
await browser.close()
fs.rmSync(dir, { recursive: true, force: true })

// proof.gif: a 16x16 two-colour GIF89a written from bytes (LZW with 2-bit codes, clear code after every pixel).
const W = 16
const bits = []
const put = (code) => { for (let b = 0; b < 3; b++) bits.push((code >> b) & 1) }
put(4)
for (let i = 0; i < W * W; i++) { put(((i % W) + Math.floor(i / W)) % 2); put(4) }
put(5)
const data = []
for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((v, b, k) => v | (b << k), 0))
const chunks = []
for (let i = 0; i < data.length; i += 255) chunks.push(Buffer.from([Math.min(255, data.length - i), ...data.slice(i, i + 255)]))
fs.writeFileSync(path.join(here, 'proof.gif'), Buffer.concat([
  Buffer.from('GIF89a'), Buffer.from([W, 0, W, 0, 0x80, 0, 0, 0x1f, 0x4e, 0xd8, 0xff, 0xff, 0xff]),
  Buffer.from([0x2c, 0, 0, 0, 0, W, 0, W, 0, 0, 2]), ...chunks, Buffer.from([0, 0x3b]),
]))

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { checkProof, pruneProofs, PROOF_TYPES } from './lib/proofs.mjs'
import { loadConfig } from './lib/config.mjs'
import { run } from './runbooks.mjs'

const RUN1 = '2026-11-27-1000-billing.pay'
const RUN2 = '2026-11-27-1400-billing.pay'
const OTHER = '2026-11-27-1200-billing.pay-later'

const report = (id, runName, proofs) => `---
runbook: ${id}
run: ${runName}
date: 2026-11-27 10:00
commit: "abc1234"
branch: feat/pay
mode: headless
partial: false
proofs: [${proofs.join(', ')}]
result: passed
---

# Run ${runName}

| Step | State | Seen | Evidence |
|---|---|---|---|
| S01 | passed | ok | \`S01.png\` |
`

// A temp project with reports r1 (older) and r2 for billing.pay and a report of billing.pay-later, each with a video.webm.
function withProject(fn) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'runbooks-proofs-')))
  try {
    fs.mkdirSync(path.join(root, 'docs/runbooks/_runs'), { recursive: true })
    fs.writeFileSync(path.join(root, 'docs/runbooks/runbooks.config.json'), JSON.stringify({ version: 1, paths: { runbooks: 'docs/runbooks', evidence: '.runbooks/evidence' } }))
    for (const [id, name] of [['billing.pay', RUN1], ['billing.pay', RUN2], ['billing.pay-later', OTHER]]) {
      const rel = `.runbooks/evidence/${name}/video.webm`
      fs.mkdirSync(path.join(root, '.runbooks/evidence', name), { recursive: true })
      fs.writeFileSync(path.join(root, rel), 'video')
      fs.writeFileSync(path.join(root, '.runbooks/evidence', name, 'S01.png'), 'png')
      fs.writeFileSync(path.join(root, 'docs/runbooks/_runs', `${name}.md`), report(id, name, [rel]))
    }
    return fn({ root, config: loadConfig(root) })
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

const exists = (root, rel) => fs.existsSync(path.join(root, rel))
const video = (name) => `.runbooks/evidence/${name}/video.webm`

test('checkProof accepts a webm and a gif inside evidence', () => withProject(({ root, config }) => {
  const gif = `.runbooks/evidence/${RUN1}/demo.GIF`
  fs.writeFileSync(path.join(root, gif), 'gif')
  assert.deepEqual(PROOF_TYPES, { '.webm': 'video/webm', '.gif': 'image/gif' })
  assert.deepEqual(checkProof(root, config, video(RUN1)), { file: path.join(root, video(RUN1)), type: 'video/webm' })
  assert.deepEqual(checkProof(root, config, gif), { file: path.join(root, gif), type: 'image/gif' })
}))

test('checkProof rejects a non-string, another extension, a missing file, ../ outside evidence, an absolute path outside evidence, and a symlink inside evidence that points out', () => withProject(({ root, config }) => {
  const outside = path.join(root, 'secret.webm')
  fs.writeFileSync(outside, 'secret')
  fs.mkdirSync(path.join(root, '.runbooks/evidence-other'))
  fs.writeFileSync(path.join(root, '.runbooks/evidence-other/a.webm'), 'x')
  fs.symlinkSync(outside, path.join(root, '.runbooks/evidence', RUN1, 'link.webm'))
  fs.symlinkSync(root, path.join(root, '.runbooks/evidence', RUN1, 'dir'))
  const reason = (rel) => checkProof(root, config, rel).reason
  assert.equal(reason(undefined), 'not a path')
  assert.equal(reason(42), 'not a path')
  assert.equal(reason(''), 'not a path')
  assert.equal(reason(`.runbooks/evidence/${RUN1}/S01.png`), 'not a proof file')
  assert.equal(reason(`.runbooks/evidence/${RUN1}/none.webm`), 'missing')
  assert.equal(reason(`.runbooks/evidence/${RUN1}/../../../secret.webm`), 'outside evidence')
  assert.equal(reason(outside), 'outside evidence')
  assert.equal(reason(`.runbooks/evidence/${RUN1}/link.webm`), 'outside evidence')
  assert.equal(reason(`.runbooks/evidence/${RUN1}/dir/secret.webm`), 'outside evidence')
  assert.equal(reason('.runbooks/evidence-other/a.webm'), 'outside evidence')
  assert.equal(reason('.runbooks/evidence'), 'not a proof file')
}))

test('checkProof says outside evidence when the evidence folder is missing', () => withProject(({ root, config }) => {
  fs.mkdirSync(path.join(root, 'elsewhere'))
  fs.writeFileSync(path.join(root, 'elsewhere/a.webm'), 'x')
  fs.rmSync(path.join(root, '.runbooks'), { recursive: true })
  assert.equal(checkProof(root, config, 'elsewhere/a.webm').reason, 'outside evidence')
}))

test('checkProof rejects every proof when paths.evidence is the project root or above a folder of it', () => withProject(({ root }) => {
  fs.mkdirSync(path.join(root, 'public'))
  fs.writeFileSync(path.join(root, 'public/hero.gif'), 'gif')
  for (const evidence of ['.', '', 'docs/..']) {
    const config = { paths: { runbooks: 'docs/runbooks', evidence } }
    assert.equal(checkProof(root, config, 'public/hero.gif').reason, 'outside evidence', `evidence ${JSON.stringify(evidence)}`)
    assert.equal(checkProof(root, config, video(RUN1)).reason, 'outside evidence', `evidence ${JSON.stringify(evidence)}`)
  }
}))

test('checkProof says outside evidence when paths.evidence is not a string', () => withProject(({ root, config }) => {
  for (const evidence of [null, 5, undefined, ['.runbooks/evidence'], {}]) {
    const bad = { ...config, paths: { ...config.paths, evidence } }
    assert.deepEqual(checkProof(root, bad, video(RUN1)), { reason: 'outside evidence' }, `evidence ${JSON.stringify(evidence)}`)
  }
}))

test('pruneProofs deletes nothing and does not throw when paths.evidence is not a string', () => withProject(({ root, config }) => {
  for (const evidence of [null, 5]) {
    const bad = { ...config, paths: { ...config.paths, evidence } }
    const result = pruneProofs(root, bad, 'billing.pay', RUN2)
    assert.deepEqual(result.deleted, [])
    assert.deepEqual(result.skipped, [{ path: video(RUN1), reason: 'outside evidence' }])
    assert.equal(exists(root, video(RUN1)), true)
  }
}))

test('pruneProofs deletes the older reports\' proofs and keeps --keep\'s', () => withProject(({ root, config }) => {
  const result = pruneProofs(root, config, 'billing.pay', RUN2)
  assert.equal(exists(root, video(RUN1)), false)
  assert.equal(exists(root, video(RUN2)), true)
  assert.deepEqual(result, { kept: RUN2, deleted: [video(RUN1)], skipped: [] })
  assert.equal(pruneProofs(root, config, 'billing.pay', `${RUN2}.md`).kept, RUN2)
}))

test('pruneProofs leaves screenshots, reports and other runbooks\' proofs', () => withProject(({ root, config }) => {
  pruneProofs(root, config, 'billing.pay', RUN2)
  assert.equal(exists(root, `.runbooks/evidence/${RUN1}/S01.png`), true)
  assert.equal(exists(root, `docs/runbooks/_runs/${RUN1}.md`), true)
  assert.equal(exists(root, video(OTHER)), true)
}))

test('pruneProofs does not delete a proof the kept report also lists', () => withProject(({ root, config }) => {
  const rel = video(RUN1)
  fs.writeFileSync(path.join(root, `docs/runbooks/_runs/${RUN2}.md`), report('billing.pay', RUN2, [rel]))
  const result = pruneProofs(root, config, 'billing.pay', RUN2)
  assert.equal(exists(root, rel), true)
  assert.deepEqual(result.deleted, [])
  assert.deepEqual(result.skipped.map((s) => s.path), [rel])
}))

test('pruneProofs skips what checkProof rejects', () => withProject(({ root, config }) => {
  fs.writeFileSync(path.join(root, 'docs/runbooks/_runs', `${RUN1}.md`), report('billing.pay', RUN1, ['/etc/hosts.webm', '../x.gif', 'docs/runbooks/_runs/' + RUN1 + '.md']))
  const result = pruneProofs(root, config, 'billing.pay', RUN2)
  assert.deepEqual(result.deleted, [])
  assert.deepEqual(result.skipped, [
    { path: '/etc/hosts.webm', reason: 'missing' },
    { path: '../x.gif', reason: 'missing' },
    { path: `docs/runbooks/_runs/${RUN1}.md`, reason: 'not a proof file' },
  ])
  assert.equal(exists(root, `docs/runbooks/_runs/${RUN1}.md`), true)
}))

test('pruneProofs throws and deletes nothing when --keep is missing or another runbook\'s', () => withProject(({ root, config }) => {
  assert.throws(() => pruneProofs(root, config, 'billing.pay', '2026-11-27-1500-billing.pay'), /no report "2026-11-27-1500-billing.pay.md" in _runs/)
  assert.throws(() => pruneProofs(root, config, 'billing.pay', OTHER), /report 2026-11-27-1200-billing.pay-later.md belongs to billing.pay-later/)
  assert.throws(() => pruneProofs(root, config, 'billing.pay', '../x'), /no report/)
  for (const name of [RUN1, RUN2, OTHER]) assert.equal(exists(root, video(name)), true)
}))

test('prune-proofs CLI prints deleted and skipped lines and exits non-zero on a bad --keep', () => withProject(({ root }) => {
  fs.writeFileSync(path.join(root, 'docs/runbooks/_runs', `${RUN1}.md`), report('billing.pay', RUN1, [video(RUN1), '../x.gif']))
  const bad = run(['prune-proofs', 'billing.pay', '--keep', '2026-11-27-1500-billing.pay', '--root', root])
  assert.notEqual(bad.code, 0)
  assert.match(bad.stderr, /no report/)
  assert.equal(exists(root, video(RUN1)), true)
  const noKeep = run(['prune-proofs', 'billing.pay', '--root', root])
  assert.notEqual(noKeep.code, 0)
  assert.match(noKeep.stderr, /prune-proofs needs a runbook id and --keep/)
  const ok = run(['prune-proofs', 'billing.pay', '--keep', RUN2, '--root', root])
  assert.equal(ok.code, 0)
  assert.equal(ok.stdout, `deleted ${video(RUN1)}\nskipped ../x.gif: missing\n`)
  assert.deepEqual(JSON.parse(run(['prune-proofs', 'billing.pay', '--keep', RUN2, '--root', root, '--json']).stdout), { kept: RUN2, deleted: [], skipped: [{ path: video(RUN1), reason: 'missing' }, { path: '../x.gif', reason: 'missing' }] })
  // parseArgs reads "--json <id>" as a value, so the id can follow --json.
  assert.equal(JSON.parse(run(['prune-proofs', '--json', 'billing.pay', '--keep', RUN2, '--root', root]).stdout).kept, RUN2)
}))

test('checkProof rejects a directory named like a proof', () => withProject(({ root, config }) => {
  const rel = `.runbooks/evidence/${RUN1}/x.webm`
  fs.mkdirSync(path.join(root, rel))
  assert.deepEqual(checkProof(root, config, rel), { reason: 'not a proof file' })
}))

test('pruneProofs reports a failed deletion as skipped and still deletes the others', { skip: process.getuid?.() === 0 }, () => withProject(({ root, config }) => {
  const locked = `.runbooks/evidence/${RUN1}/locked`
  fs.mkdirSync(path.join(root, locked))
  fs.writeFileSync(path.join(root, locked, 'a.webm'), 'a')
  const dir = `.runbooks/evidence/${RUN1}/dir.webm`
  fs.mkdirSync(path.join(root, dir))
  fs.writeFileSync(path.join(root, 'docs/runbooks/_runs', `${RUN1}.md`), report('billing.pay', RUN1, [`${locked}/a.webm`, dir, video(RUN1)]))
  fs.chmodSync(path.join(root, locked), 0o555)
  try {
    const result = pruneProofs(root, config, 'billing.pay', RUN2)
    assert.deepEqual(result.deleted, [video(RUN1)])
    assert.deepEqual(result.skipped, [
      { path: `${locked}/a.webm`, reason: 'EACCES' },
      { path: dir, reason: 'not a proof file' },
    ])
    assert.equal(exists(root, video(RUN1)), false)
    assert.equal(exists(root, `${locked}/a.webm`), true)
  } finally {
    fs.chmodSync(path.join(root, locked), 0o755)
  }
}))

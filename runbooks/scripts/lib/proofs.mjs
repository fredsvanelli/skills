import fs from 'node:fs'
import path from 'node:path'
import { listReports, reportByName } from './reports.mjs'

// The proof types the UI serves, by extension. checkProof gates /media and pruneProofs.
export const PROOF_TYPES = { '.webm': 'video/webm', '.gif': 'image/gif' }

function realOrNull(file) {
  try {
    return fs.realpathSync(file)
  } catch {
    return null
  }
}

// The real evidence folder, or null when the config's value is not a string (a hand-edited config can hold anything)
// or the folder is missing or not strictly inside the real project root.
function evidenceDir(root, config) {
  if (typeof config.paths.evidence !== 'string') return null
  const evidence = realOrNull(path.resolve(root, config.paths.evidence))
  const base = realOrNull(root)
  return evidence && base && evidence.startsWith(base + path.sep) ? evidence : null
}

// A proof is accepted only when its real path (symlinks followed) is strictly inside the real evidence folder.
export function checkProof(root, config, rel) {
  if (typeof rel !== 'string' || rel === '') return { reason: 'not a path' }
  const type = PROOF_TYPES[path.extname(rel).toLowerCase()]
  if (!type) return { reason: 'not a proof file' }
  const file = realOrNull(path.resolve(root, rel))
  if (!file) return { reason: 'missing' }
  const evidence = evidenceDir(root, config)
  if (!evidence || !file.startsWith(evidence + path.sep)) return { reason: 'outside evidence' }
  let stat
  try {
    stat = fs.statSync(file)
  } catch {
    return { reason: 'missing' } // The file vanished between realpath and stat.
  }
  if (!stat.isFile()) return { reason: 'not a proof file' }
  return { file, type }
}

// Deletes the proofs of every report of the runbook except keepRun, and nothing else. Throws before it deletes.
export function pruneProofs(root, config, id, keepRun) {
  const name = String(keepRun).replace(/\.md$/, '') + '.md'
  const kept = reportByName(root, config.paths.runbooks, name)
  if (!kept) throw new Error(`no report "${name}" in _runs`)
  if (kept.runbook !== id) throw new Error(`report ${name} belongs to ${kept.runbook}`)
  const protectedFiles = new Set(kept.proofs.map((rel) => checkProof(root, config, rel).file).filter(Boolean))
  const result = { kept: name.replace(/\.md$/, ''), deleted: [], skipped: [] }
  for (const report of listReports(root, config.paths.runbooks, id)) {
    if (report.name === name) continue
    for (const rel of report.proofs) {
      const proof = checkProof(root, config, rel)
      if (!proof.file) result.skipped.push({ path: rel, reason: proof.reason })
      else if (protectedFiles.has(proof.file)) result.skipped.push({ path: rel, reason: 'kept report lists it too' })
      else {
        try {
          fs.rmSync(proof.file)
          result.deleted.push(rel)
        } catch (err) {
          result.skipped.push({ path: rel, reason: err.code ?? err.message })
        }
      }
    }
  }
  return result
}

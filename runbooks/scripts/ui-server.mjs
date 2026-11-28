// runbooks UI server. Read-only: it serves the views of the runbooks on disk to templates/ui.html.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from './lib/args.mjs'
import { loadConfig } from './lib/config.mjs'
import { todayLocal } from './lib/stale.mjs'
import { reportByName } from './lib/reports.mjs'
import { checkProof } from './lib/proofs.mjs'
import { runbooksView, runbookView, historyView, reportView, coverageView, rolesView, roleView } from './lib/explore.mjs'

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '[::1]']
const PAGE = fileURLToPath(new URL('../templates/ui.html', import.meta.url))

// True when the Host header names this machine, so a page on another site cannot read the views through DNS rebinding.
function localHost(host) {
  try {
    return LOCAL_HOSTS.includes(new URL(`http://${host}`).hostname)
  } catch {
    return false
  }
}

// Decodes one path segment. A malformed escape returns null, which the caller answers with 404.
function decode(segment) {
  try {
    return decodeURIComponent(segment)
  } catch {
    return null
  }
}

// The bytes a Range header asks for: { start, end } (inclusive), 'unsatisfiable', or null to ignore it and send the whole
// file (no header, multi-range, or a spec this parser does not know; RFC 9110 lets a server ignore a Range).
function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '')
  if (!match || (match[1] === '' && match[2] === '')) return null
  if (match[1] === '') return suffixRange(Number(match[2]), size)
  const start = Number(match[1])
  if (match[2] !== '' && Number(match[2]) < start) return null
  if (start >= size) return 'unsatisfiable'
  return { start, end: match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1) }
}

// bytes=-<last>: the file's last bytes. -0, or any suffix of an empty file, has no bytes to send.
function suffixRange(last, size) {
  return last === 0 || size === 0 ? 'unsatisfiable' : { start: Math.max(size - last, 0), end: size - 1 }
}

export function createUiServer({ root, configPath, today = todayLocal, html = () => fs.readFileSync(PAGE, 'utf8') }) {
  const sendJson = (res, status, value) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify(value))
  }
  const found = (res, value) => (value === null ? sendJson(res, 404, { error: 'not found' }) : sendJson(res, 200, value))

  // Streams the proof at /media/runs/<report name>/<index>. Every failure, a file that vanished included, is a 404.
  function media(req, res, name, index, rest) {
    const notFound = () => sendJson(res, 404, { error: 'not found' })
    if (name === undefined || !/^\d+$/.test(index ?? '') || rest.length > 0) return notFound()
    let proof
    let size
    try {
      const config = loadConfig(root, configPath)
      const rel = reportByName(root, config.paths.runbooks, name)?.proofs[Number(index)]
      proof = checkProof(root, config, rel)
      if (!proof.file) return notFound()
      size = fs.statSync(proof.file).size
    } catch {
      return notFound()
    }
    const range = parseRange(req.headers.range, size)
    if (range === 'unsatisfiable') {
      res.writeHead(416, { 'content-range': `bytes */${size}`, 'cache-control': 'no-store' })
      return res.end()
    }
    const headers = { 'content-type': proof.type, 'accept-ranges': 'bytes', 'cache-control': 'no-store' }
    if (range) Object.assign(headers, { 'content-range': `bytes ${range.start}-${range.end}/${size}`, 'content-length': range.end - range.start + 1 })
    else headers['content-length'] = size
    const stream = fs.createReadStream(proof.file, range ?? {})
    stream.on('open', () => {
      res.writeHead(range ? 206 : 200, headers)
      stream.pipe(res)
    })
    stream.on('error', () => (res.headersSent ? res.destroy() : notFound()))
    res.on('close', () => stream.destroy())
  }

  function route(req, res, url) {
    const segments = url.pathname.split('/').slice(1).map(decode)
    if (segments.includes(null)) return sendJson(res, 404, { error: 'not found' })
    const [first, second, id, third, ...rest] = segments
    if (url.pathname === '/') {
      const page = html()
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      return res.end(page)
    }
    // <video src> cannot send x-runbooks; this route runs no command and serves only listed proofs inside paths.evidence.
    if (first === 'media' && second === 'runs') return media(req, res, id, third, rest)
    if (first !== 'api') return sendJson(res, 404, { error: 'not found' })
    // A page on another site can send a plain GET, which would run the config's command sources. It
    // cannot add this header without a CORS preflight, and the server approves none.
    if (req.headers['x-runbooks'] !== '1') return sendJson(res, 403, { error: 'missing x-runbooks header' })
    const config = loadConfig(root, configPath)
    if (second === 'runbooks' && id === undefined) return sendJson(res, 200, runbooksView(root, config, { today: today() }))
    if (second === 'runbook' && id && third === undefined) return found(res, runbookView(root, config, id, { today: today() }))
    if (second === 'runbook' && id && third === 'runs' && rest.length === 0) return found(res, historyView(root, config, id))
    if (second === 'roles' && id === undefined) return sendJson(res, 200, rolesView(root, config, { today: today() }))
    if (second === 'role' && id && third === undefined) return found(res, roleView(root, config, id))
    if (second === 'runs' && id === undefined) return sendJson(res, 404, { error: 'not found' })
    if (second === 'runs' && third === undefined) return found(res, reportView(root, config, id))
    if (second === 'coverage' && id === undefined) {
      const filters = Object.fromEntries(['capability', 'feature', 'path', 'slice', 'role']
        .filter((key) => url.searchParams.has(key)).map((key) => [key, url.searchParams.get(key)]))
      return sendJson(res, 200, coverageView(root, config, filters))
    }
    return sendJson(res, 404, { error: 'not found' })
  }

  return http.createServer((req, res) => {
    try {
      if (!localHost(req.headers.host)) return sendJson(res, 403, { error: 'forbidden host' })
      if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
      route(req, res, new URL(req.url, 'http://localhost'))
    } catch (err) {
      if (!res.headersSent) sendJson(res, 500, { error: String(err?.message ?? err) })
      else res.end()
    }
  })
}

// Listens on 127.0.0.1, prints the listening line and closes on SIGINT or SIGTERM. Exits 2 when the port is taken.
export function serveUi({ root, configPath, port, html }) {
  const server = createUiServer({ root, configPath, ...(html ? { html } : {}) })
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      process.stderr.write(`runbooks: port ${port} is in use; stop what holds it or pass --port\n`)
    } else {
      process.stderr.write(`runbooks: ${err.message}\n`)
    }
    process.exit(2)
  })
  server.listen(port, '127.0.0.1', () => {
    process.stdout.write(`runbooks-ui listening on http://127.0.0.1:${server.address().port}\n`)
  })
  const stop = () => {
    server.close()
    server.closeAllConnections()
    process.exit(0)
  }
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop)
  // npm runs the script through sh, which dies on SIGTERM without passing it on: a new parent means it is gone. Only
  // under npm run runbooks:ui, because a copy started with `node ... &` must outlive the shell that started it.
  if (process.env.npm_lifecycle_event === 'runbooks:ui') {
    const parent = process.ppid
    setInterval(() => {
      if (process.ppid !== parent) stop()
    }, 500).unref()
  }
  return server
}

// The flags of `runbooks.mjs ui` and of the project's copy. Unknown flags, such as --model, are ignored.
export function uiCliOptions(argv, cwd = process.cwd()) {
  const { options } = parseArgs(argv)
  const port = options.port === undefined ? 4020 : Number(options.port)
  if (options.port !== undefined && (typeof options.port !== 'string' || !/^\d+$/.test(options.port) || port > 65535)) {
    throw new Error('--port must be an integer from 0 to 65535')
  }
  const root = path.resolve(cwd, typeof options.root === 'string' ? options.root : '.')
  const configPath = typeof options.config === 'string' ? options.config : undefined
  return { root, configPath, port }
}

// Starts the server from the command line. A bad flag or config prints one runbooks: line and exits 2.
export function startUi(argv, { cwd = process.cwd(), html } = {}) {
  try {
    const { root, configPath, port } = uiCliOptions(argv, cwd)
    loadConfig(root, configPath)
    return serveUi({ root, configPath, port, html })
  } catch (err) {
    process.stderr.write(`runbooks: ${err.message}\n`)
    process.exit(2)
  }
}

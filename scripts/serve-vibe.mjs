#!/usr/bin/env node
// Development-only static server. Does not start the retained legacy Express API.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { resolve, sep, extname } from 'node:path'
const root = resolve('dist/vibe')
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' }
const headerRules = []
let activeRule = null
for (const rawLine of (await readFile('public/vibe-headers', 'utf8')).split(/\r?\n/)) {
  const trimmed = rawLine.trim()
  if (!trimmed || trimmed.startsWith('#')) continue
  if (!rawLine.startsWith('  ')) {
    activeRule = { pattern: trimmed, entries: [] }
    headerRules.push(activeRule)
    continue
  }
  if (!activeRule) continue
  if (trimmed.startsWith('!')) {
    activeRule.entries.push({ remove: trimmed.slice(1).trim().toLowerCase() })
    continue
  }
  const at = trimmed.indexOf(':')
  if (at > 0) activeRule.entries.push({ name: trimmed.slice(0, at).trim(), value: trimmed.slice(at + 1).trim() })
}
function headersForPath(pathname) {
  const out = {}
  for (const rule of headerRules) {
    const matches = rule.pattern === '/*' || rule.pattern === pathname || (rule.pattern.endsWith('/*') && pathname.startsWith(rule.pattern.slice(0, -1)))
    if (!matches) continue
    for (const entry of rule.entries) {
      if (entry.remove) {
        for (const key of Object.keys(out)) {
          if (key.toLowerCase() === entry.remove) delete out[key]
        }
      } else {
        out[entry.name] = entry.value
      }
    }
  }
  return out
}
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  const headers = headersForPath(url.pathname)
  try {
    if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405).end(); return }
    const path = resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname === '/editor' || url.pathname === '/editor/' ? '/editor.html' : url.pathname === '/dashboard' || url.pathname === '/dashboard/' ? '/dashboard.html' : url.pathname === '/plugins' || url.pathname === '/plugins/' ? '/plugins.html' : url.pathname === '/signin' || url.pathname === '/signin/' ? '/signin.html' : url.pathname === '/asensado/admin' || url.pathname === '/asensado/admin/' ? '/asensado/admin/index.html' : url.pathname))
    if (!path.startsWith(root + sep) || !(await stat(path)).isFile()) { response.writeHead(404, headers).end('Not found'); return }
    const data = await readFile(path)
    response.writeHead(200, { ...headers, 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
    response.end(request.method === 'HEAD' ? undefined : data)
  } catch { response.writeHead(404, headers).end('Not found') }
})
server.listen(Number(process.env.PORT || 6805), '127.0.0.1', () => console.log(`Likha Web: http://127.0.0.1:${server.address().port}`))

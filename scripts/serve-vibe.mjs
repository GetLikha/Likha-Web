#!/usr/bin/env node
// Development-only static server. Does not start the retained legacy Express API.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { resolve, sep, extname } from 'node:path'
const root = resolve('dist/vibe')
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' }
const headers = Object.fromEntries((await readFile('public/vibe-headers', 'utf8')).split('\n').filter(line => line.startsWith('  ')).map(line => { const at = line.indexOf(':'); return [line.slice(2, at), line.slice(at + 1).trim()] }))
const server = createServer(async (request, response) => {
  try {
    if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405).end(); return }
    const url = new URL(request.url, 'http://localhost')
    const path = resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname === '/editor' || url.pathname === '/editor/' ? '/editor.html' : url.pathname === '/dashboard' || url.pathname === '/dashboard/' ? '/dashboard.html' : url.pathname === '/plugins' || url.pathname === '/plugins/' ? '/plugins.html' : url.pathname === '/signin' || url.pathname === '/signin/' ? '/signin.html' : url.pathname === '/asensado/admin' || url.pathname === '/asensado/admin/' ? '/asensado/admin/index.html' : url.pathname))
    if (!path.startsWith(root + sep) || !(await stat(path)).isFile()) { response.writeHead(404, headers).end('Not found'); return }
    const data = await readFile(path)
    response.writeHead(200, { ...headers, 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
    response.end(request.method === 'HEAD' ? undefined : data)
  } catch { response.writeHead(404, headers).end('Not found') }
})
server.listen(Number(process.env.PORT || 6805), '127.0.0.1', () => console.log(`Likha Web: http://127.0.0.1:${server.address().port}`))

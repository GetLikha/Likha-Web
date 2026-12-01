#!/usr/bin/env node
// Asset measurements only; this does not measure Lighthouse or interaction latency.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
const measurements = {}
for (const page of ['index.html', 'dashboard.html', 'editor.html']) {
  const html = readFileSync(join('dist/vibe', page), 'utf8')
  const paths = [...html.matchAll(/(?:src|href)=["\']?(\/?(?:js|css)\/[^"\'<>\s?#]+\.(?:js|css))/g)].map(match => match[1].replace(/^\//, ''))
  if (!paths.length) throw new Error(`No compiled assets found in ${page}; update the HTML parser before accepting this measurement.`)
  const files = [...new Set(paths)].map(path => {
    const bytes = readFileSync(join('dist/vibe', path))
    return { path, bytes: bytes.length, gzipBytes: gzipSync(bytes).length }
  })
  const jsBytes = files.filter(file => file.path.endsWith('.js')).reduce((sum, file) => sum + file.bytes, 0)
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0)
  measurements[page] = { htmlBytes: Buffer.byteLength(html), initialJavaScriptBytes: jsBytes, initialAssetBytes: totalBytes, files }
  console.log(`${page}: ${jsBytes} bytes initial JS; ${totalBytes} bytes initial JS + CSS`)
  const limit = page === 'index.html' ? 20 * 1024 : page === 'dashboard.html' ? 100 * 1024 : 1450 * 1024
  if (jsBytes > limit) throw new Error(`${page} exceeds the measured initial-JavaScript development budget of ${limit} bytes.`)
}
writeFileSync('docs/benchmarks/vibe-bundle.json', JSON.stringify({ note: 'Compiled entry asset sizes. Different retained feature sets make upstream comparisons non-equivalent. No runtime-performance claim.', measurements }, null, 2) + '\n')

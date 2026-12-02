#!/usr/bin/env node
// Sequential child execution with explicit exit and signal handling.
import { spawnSync } from 'node:child_process'
import { copyFileSync, cpSync } from 'node:fs'
const steps = [['node_modules/typescript/bin/tsc', '--noEmit', '-p', 'tsconfig.platform.json'], ['node_modules/typescript/bin/tsc', '--noEmit', '-p', 'tsconfig.vibe.json'], ['node_modules/webpack-cli/bin/cli.js', '--config', 'webpack.vibe.config.js']]
for (const args of steps) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status || 1)
}
copyFileSync('public/vibe-preview.js', 'dist/vibe/vibe-preview.js')
copyFileSync('public/likha-motion.js', 'dist/vibe/likha-motion.js')
copyFileSync('public/vibe-headers', 'dist/vibe/_headers')
copyFileSync('public/vibe-redirects', 'dist/vibe/_redirects')
cpSync('public/previews', 'dist/vibe/previews', { recursive: true })
console.log('Likha Web built in dist/vibe/.')

// Renders the share card og.png (1200x630) from tools/og.html. Needs Playwright: node tools/og.mjs [path/to/playwright/index.mjs]
// AGPL-3.0-or-later, Copyright (c) 2026 Melvin Carvalho
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const { chromium } = await import(process.argv[2] || 'playwright')
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } })
await p.goto(pathToFileURL(path.join(here, 'og.html')).href); await p.waitForTimeout(500)
await p.screenshot({ path: path.join(here, '..', 'og.png') }); await b.close()

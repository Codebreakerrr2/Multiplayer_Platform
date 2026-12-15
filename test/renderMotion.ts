import { chromium } from 'playwright-core'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import type { inspectMotion } from './inspectMotion'

const dir = process.env.CAPTURE_DIR!
assert(dir, 'Set CAPTURE_DIR to the original browser recording directory')
const trace = JSON.parse(await readFile(join(dir, 'trace.json'), 'utf8'))
const out = join(dir, 'side')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(process.argv[2] ?? 'http://127.0.0.1:3100')
  const film = await page.evaluateHandle(async (trace) => {
    const url = '/test/inspectMotion.ts'
    const module: { inspectMotion: typeof inspectMotion } = await import(url)
    return module.inspectMotion(trace)
  }, trace)
  const total = await film.evaluate((movie) => movie.length)
  for (let i = 0; i < total; i++) {
    const data = await film.evaluate((movie, i) => movie.frame(i), i)
    await writeFile(join(out, String(i).padStart(4, '0') + '.jpg'), Buffer.from(data, 'base64'))
    assert.deepEqual(errors, [])
    if (!(i % 30)) console.log(i + 1, '/', total)
  }
} finally {
  await browser.close()
}

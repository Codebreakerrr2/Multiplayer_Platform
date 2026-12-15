import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { WALKWAY } from '../shared/level'

// Drive the public client with real key/button events. The optional profile
// exposes acknowledgements for observation only. No injected state or time.
const url = new URL(process.argv[2] ?? 'http://127.0.0.1:3000')
url.searchParams.set('stats', '1')
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-renderer-backgrounding'],
})
const out = process.env.CAPTURE_DIR
const frames: { file: string; time: number }[] = []
const writes: Promise<void>[] = []
try {
  const page = await browser.newPage({ viewport: { width: 1088, height: 612 } })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  if (out) {
    // Capture only this page's stereo game mix, without using a microphone
    // or recording anything else on the machine.
    await page.addInitScript({ path: 'test/recordAudio.js' })
  }
  await page.goto(url.href)
  if (out) {
    await mkdir(out, { recursive: true })
    const session = await page.context().newCDPSession(page)
    session.on('Page.screencastFrame', (f) => {
      void session.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
      const file = String(frames.length).padStart(4, '0') + '.jpg'
      frames.push({ file, time: f.metadata.timestamp! })
      writes.push(writeFile(join(out, file), Buffer.from(f.data, 'base64')))
    })
    await session.send('Page.startScreencast', { format: 'jpeg', quality: 88, everyNthFrame: 1 })
  }
  await page.click('#solo')
  await page.waitForSelector('#game[data-grounded]')
  if (await page.isVisible('#focus')) await page.click('#focus')
  page.setDefaultTimeout(4500)
  const key = page.keyboard
  const report = async (action: string) => {
    const d = await page.evaluate(() => ({ ...document.getElementById('game')!.dataset }))
    console.log(
      action,
      [d.x, d.y, d.z].map((v) => Number(v).toFixed(2)),
      'Ziel',
      Number(d.nearest).toFixed(1),
      'Treffer',
      d.bladeHits,
      d.pullHits,
      d.cutHits,
      'LP',
      d.life,
      'Angriffe',
      d.threats,
    )
    return d
  }
  await report('Start')
  await key.down('Shift')
  await key.down('a')
  await page.waitForTimeout(120)
  await key.press('Space')
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.z) < -6.55)
  await key.up('a')
  await page.waitForFunction((h) => {
    const d = document.getElementById('game')!.dataset
    return d.grounded === 'true' && Number(d.y) === h
  }, WALKWAY.height)
  await report('Landung')
  await page.waitForTimeout(160)
  await key.down('d')
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.z) > -5.75)
  await key.up('d')
  await key.up('Shift')
  await key.down('w')
  await page.waitForTimeout(135)
  await key.up('w')
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.nearest) < 2.9)
  await report('Annäherung')
  for (let n = 1; n <= 3; n++) {
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForTimeout(145)
  }
  await page.waitForFunction(() => document.getElementById('game')!.dataset.slash === '3')
  const combo = await report('Kombo')
  assert.ok(Number(combo.bladeHits) >= 3)
  // Approach until a survivor or the next runner telegraphs an attack.
  await page.waitForTimeout(330)
  await key.down('w')
  await page.waitForFunction(() => {
    const d = document.getElementById('game')!.dataset
    return Number(d.x) < 1 || Number(d.threats) > 0
  })
  await key.up('w')
  // Read the telegraph in one pass. No extra round trip to the renderer
  // before the dodge while the attack window is open.
  const windup = await page.waitForFunction(
    () => {
      const d = document.getElementById('game')!.dataset
      return Number(d.threats) > 0 ? { life: d.life, x: d.x, threats: d.threats } : null
    },
    undefined,
    { timeout: 8500, polling: 10 },
  )
  await Promise.all([key.down('s'), key.down('c')])
  const threat = await windup.jsonValue()
  console.log('Angriff', threat)
  assert.ok(threat)
  await page.waitForTimeout(85)
  await Promise.all([key.up('c'), key.up('s')])
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.dodge) > 0)
  await page.waitForTimeout(560)
  const dash = await report('Dash')
  assert.equal(dash.evaded, 'true')
  assert.equal(dash.life, threat.life)
  assert.ok(Number(dash.x) > Number(threat.x) + 2)
  await key.down('w')
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.x) < -1.0)
  await key.up('w')
  await page.mouse.down({ button: 'right' })
  await page.mouse.up({ button: 'right' })
  await page.waitForTimeout(690)
  const pull = await report('Sog')
  assert.ok(Number(pull.pullHits) >= 2)
  await key.press('e')
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.cutHits) >= 2)
  const cut = await report('Dimensionsschnitt')
  await key.down('w')
  await page.waitForFunction(
    (x) => Number(document.getElementById('game')!.dataset.x) < x - 0.4,
    Number(cut.x),
  )
  await report('Weiterlaufen')
  await page.waitForTimeout(600)
  await key.up('w')
  assert.deepEqual(errors, [])
  if (out) {
    const audio = await page.evaluate<{ start: number; data: number[] }>('window.finishRecording()')
    await writeFile(join(out, 'audio.webm'), Buffer.from(audio.data))
    await writeFile(join(out, 'offset.txt'), String(audio.start - frames[0].time))
  }
} finally {
  await browser.close()
  if (out) {
    await Promise.all(writes)
    const concat = frames
      .map(
        ({ file, time }, i) =>
          "file '" +
          file +
          "'\nduration " +
          Math.max(0.001, (frames[i + 1]?.time ?? time + 0.1) - time).toFixed(5),
      )
      .join('\n')
    await writeFile(join(out, 'frames.txt'), concat + '\n')
  }
}

import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import type { Snapshot, GameEvent } from '../shared/game'

// The route is driven exclusively by real keyboard and mouse events against
// the regular Solo room. Read #game's optional diagnostics for the verdict.
const url = new URL(process.argv[2] ?? 'http://127.0.0.1:3014')
url.searchParams.set('stats', '1')
const out = process.env.CAPTURE_DIR
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-renderer-backgrounding'],
})
const frames: { file: string; time: number }[] = []
const writes: Promise<void>[] = []
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && /shader|WebGL|effect compilation/i.test(message.text()))
      errors.push(message.text())
  })
  if (out) {
    await mkdir(out, { recursive: true })
    await page.addInitScript({ path: 'test/recordAudio.js' })
  }
  await page.goto(url.href)
  await page.click('#solo')
  await page.waitForSelector('#game[data-grounded]')
  const needsFocus = await page.evaluate(
    () => !document.pointerLockElement && !document.getElementById('resume')!.hidden,
  )
  if (needsFocus) await page.click('#focus')
  page.setDefaultTimeout(6000)
  const session = out ? await page.context().newCDPSession(page) : undefined
  if (out && session) {
    session.on('Page.screencastFrame', (frame) => {
      void session.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
      const file = String(frames.length).padStart(4, '0') + '.jpg'
      frames.push({ file, time: frame.metadata.timestamp! })
      writes.push(writeFile(join(out, file), Buffer.from(frame.data, 'base64')))
    })
    await session.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 })
  }
  // Sample pose and server feedback independently of browser automation
  // latency. A busy renderer may advance several server ticks between reads.
  const log = await page.evaluateHandle(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game')!
    const samples: { t: number; data: Record<string, string | undefined> }[] = []
    const trace: (Snapshot | GameEvent)[] = []
    canvas.addEventListener('game-frame', (event) => {
      trace.push(structuredClone((event as CustomEvent<Snapshot | GameEvent>).detail))
    })
    const observer = new MutationObserver(() => {
      samples.push({ t: Date.now() / 1000, data: { ...canvas.dataset } })
    })
    observer.observe(canvas, {
      attributes: true,
      attributeFilter: ['data-grounded', 'data-slash', 'data-blade-hits'],
    })
    return { samples, observer, trace }
  })
  const report = async (name: string) => {
    const { d, index } = await log.evaluate(({ samples }) => ({
      d: { ...document.getElementById('game')!.dataset },
      index: samples.length,
    }))
    console.log(
      name,
      [d.x, d.y, d.z].map((v) => Number(v).toFixed(2)),
      'Tempo',
      Number(d.speed).toFixed(1),
      'Ninja',
      Number(d.ninja).toFixed(2),
      'Distanz',
      Number(d.nearest).toFixed(1),
      'Treffer',
      d.bladeHits,
    )
    return Object.assign(d, { index })
  }
  const key = page.keyboard
  const pause = (ms: number) => page.waitForTimeout(ms)
  await pause(730)
  const start = await report('Stand')
  await Promise.all([key.down('Shift'), key.down('w')])
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.x) < -3)
  // Hard reversal, then curve across the lane so the dodge has space.
  const turn = await report('Sprint / Richtungswechsel')
  await Promise.all([key.up('w'), key.down('s'), key.down('d')])
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.z) > -1.9)
  await key.up('d')
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.x) > 5)
  await Promise.all([key.up('s'), key.up('Shift')])
  await pause(550)
  const stopped = await report('Abgebremst')
  const jumpStart = await log.evaluate(({ trace }) => trace.length)
  await key.press('Space')
  // An overloaded renderer can skip the frame near the top of the jump.
  // Read the received snapshots rather than requiring an rAF at that moment.
  const airborne = await page.waitForFunction(
    ({ log, jumpStart }) =>
      log.trace
        .slice(jumpStart)
        .find(
          (frame) => 'tick' in frame && frame.players.some((player) => !player.grounded && player.y > 1.2),
        ) as Snapshot | undefined,
    { log, jumpStart },
    { polling: 25 },
  )
  const air = await airborne.jsonValue()
  assert.ok(air, 'Der Server meldet die Flugphase')
  await report('Sprung')
  await page.waitForFunction(
    ({ log, tick }) =>
      log.trace.some((frame) => 'tick' in frame && frame.tick > tick && frame.players[0]?.grounded),
    { log, tick: air.tick },
    { polling: 25 },
  )
  await pause(410)
  const landing = await report('Landung')
  await Promise.all([key.down('a'), key.down('c')])
  await pause(90)
  await Promise.all([key.up('c'), key.up('a')])
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.dodge) > 0)
  await pause(450)
  const dodge = await report('Seitlicher Dash')
  await page.mouse.down({ button: 'right' })
  await page.mouse.up({ button: 'right' })
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.pullHits) > 0)
  await pause(425)
  for (let n = 0; n < 3; n++) {
    await page.mouse.down()
    await page.mouse.up()
    await pause(145)
  }
  await page.waitForFunction(() => document.getElementById('game')!.dataset.slash === '3')
  await pause(970)
  await report('Katana-Kombo')
  const { samples, trace } = await log.evaluate(({ samples, observer, trace }) => {
    observer.disconnect()
    return { samples, trace }
  })
  if (out && session) {
    await session.send('Page.stopScreencast')
    const audio = await page.evaluate<{
      start: number
      data: number[]
      clips: { file: string; time: number }[]
    }>('window.finishRecording()')
    assert.ok(frames.length > 0)
    await writeFile(join(out, 'audio.webm'), Buffer.from(audio.data))
    await writeFile(join(out, 'audio.json'), JSON.stringify(audio.clips, null, 2))
    await writeFile(join(out, 'offset.txt'), String(audio.start - frames[0].time))
    await writeFile(join(out, 'stats.json'), JSON.stringify(samples, null, 2))
    await writeFile(join(out, 'trace.json'), JSON.stringify(trace))
    // FFmpeg normally rounds JPEG timestamps to 40 ms. Give the concat
    // demuxer a millisecond time base and keep each real frame duration.
    const concat = frames.map(({ file, time }, i) => {
      const duration = Math.max(0.001, (frames[i + 1]?.time ?? time + 0.08) - time)
      return `file '${file}'\noption framerate 1000\nduration ${duration.toFixed(5)}`
    })
    await writeFile(join(out, 'frames.txt'), concat.join('\n') + '\n')
  }
  const rows = samples.map((s) => s.data)
  assert.deepEqual(errors, [])
  assert.ok(
    Number(start.speed) < 0.1 && Number(stopped.speed) < 0.1 && Number(landing.speed) < 0.1,
    'Stillstand',
  )
  const sprint = rows.slice(start.index, turn.index)
  assert.ok(
    sprint.some((d) => Number(d.speed) > 7 && Number(d.ninja) > 0.6),
    'Ninja-Sprint',
  )
  assert.ok(
    Number(start.x) - Number(turn.x) > 8 && Number(stopped.x) - Number(turn.x) > 6,
    'Richtungswechsel',
  )
  assert.ok(Number(stopped.z) - Number(start.z) > 1.5, 'Diagonalbewegung')
  assert.ok(
    rows.slice(turn.index, stopped.index).some((d) => Number(d.x) > 2 && Number(d.speed) > 7),
    'Beschleunigung nach der Wende',
  )
  const jump = trace
    .slice(jumpStart)
    .filter((frame): frame is Snapshot => 'tick' in frame && frame.tick <= air.tick + 30)
    .map((frame) => frame.players[0])
    .filter(Boolean)
  assert.ok(
    jump.some((d) => !d.grounded && d.y > 1.2),
    'Flugphase',
  )
  assert.ok(jump.some((d) => d.vy > 1) && jump.some((d) => d.vy < -1), 'Aufstieg und Fall')
  assert.equal(landing.grounded, 'true')
  assert.equal(landing.y, start.y)
  assert.ok(
    Math.abs(Number(landing.x) - Number(dodge.x)) < 0.5 && Number(landing.z) - Number(dodge.z) > 3,
    'Ausweichen',
  )
  // The server emits one slash event followed by one hit per victim.
  // Use the last cumulative count for each strike, even on a slow client.
  const totals = new Map(rows.map((d) => [d.slash, Number(d.bladeHits)]))
  assert.deepEqual([...totals.keys()], ['0', '1', '2', '3'])
  const hits = [1, 2, 3].map((n) => totals.get(String(n))! - totals.get(String(n - 1))!)
  console.log('Bestätigte Treffer je Schlag', hits)
  assert.ok(
    hits.every((count) => count > 0),
    'Jeder Schlag trifft',
  )
  console.log('✓ Stand, Sprint, Richtungswechsel, Abbremsen, Sprung, Landung, Dash, Dreierkombo und Treffer')
} finally {
  await browser.close()
  await Promise.all(writes)
}

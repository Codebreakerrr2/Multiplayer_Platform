import { chromium } from 'playwright-core'
import { Client } from '@colyseus/sdk'
import { strict as assert } from 'node:assert'
import type { Snapshot } from '../shared/game'

// Run against the normal production server. The partner uses only public room inputs.
const url = process.argv[2] ?? 'http://127.0.0.1:3014'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  for (const dual of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.goto(url + '/?stats=1')
    await page.click('#create')
    await page.waitForSelector('#roomCode')
    const room = await new Client(url).joinById(await page.innerText('#roomCode'))
    const received = new Map<number, Snapshot>()
    room.onMessage<Snapshot>('snapshot', (s) => received.set(s.tick, s))
    room.onMessage('event', () => {})
    try {
      await page.waitForSelector('#ready:enabled')
      room.send('ready')
      await page.click('#ready')
      await page.waitForSelector('#game[data-grounded]')
      if (await page.isVisible('#focus')) await page.click('#focus')
      await page.evaluate(() => {
        const canvas = document.querySelector('#game')!
        const frames: unknown[] = []
        Object.assign(window, { frames })
        canvas.addEventListener('game-frame', (e) => {
          const s = (e as CustomEvent).detail
          if (s.cores?.length) frames.push(s)
        })
      })
      await page.keyboard.press('q')
      if (dual)
        room.send('input', {
          seq: 1,
          round: 1,
          yaw: -1.1,
          pitch: 0.23,
          forward: 0,
          right: 0,
          jump: false,
          sprint: false,
          dash: false,
          melee: false,
          power: 'core',
        })
      const result = await page.evaluate(async () => {
        const canvas = document.querySelector<HTMLCanvasElement>('#game')!
        const gl = canvas.getContext('webgl2')!
        const ext = gl.getExtension('WEBGL_debug_renderer_info')
        const samples: number[] = []
        const start = performance.now()
        let last = start
        while (last - start < 4500) {
          const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
          if (now > last) samples.push(now - last)
          last = now
        }
        samples.sort((a, b) => a - b)
        return {
          frames: (window as unknown as { frames: Snapshot[] }).frames,
          renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown',
          width: canvas.width,
          height: canvas.height,
          p95: samples[Math.floor(0.95 * samples.length)],
          fps: (1000 * samples.length) / (last - start),
        }
      })
      const { frames, ...metrics } = result
      assert.equal(Math.max(...frames.map((s) => s.cores.length)), dual ? 2 : 1)
      assert.ok(
        frames.some((s) => s.cores.every((c) => c.y === 14) && s.enemies.filter((e) => e.pulled).length >= 6),
      )
      for (const s of frames) assert.deepEqual(received.get(s.tick), s)
      assert.deepEqual(errors, [])
      console.log({ dual, matched: frames.length, ...metrics })
    } finally {
      await room.leave()
      await page.close()
    }
  }
} finally {
  await browser.close()
}

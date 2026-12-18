import { strict as assert } from 'node:assert'
import { chromium, type Browser, type Page } from 'playwright-core'
import type { Snapshot } from '../shared/game'
import { WALKWAY } from '../shared/level'

// No shared browser profile, injected game state or test-only server commands.
const url = new URL(process.argv[2] ?? 'http://127.0.0.1:3014/')
url.searchParams.set('stats', '1')
url.searchParams.set('classic', '1')
const browsers: Browser[] = []
const errors: string[] = []

async function openClient() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
    args: ['--enable-unsafe-swiftshader', '--disable-renderer-backgrounding'],
  })
  browsers.push(browser)
  const page = await browser.newPage({ viewport: { width: 900, height: 540 } })
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /shader|WebGL|effect compilation/i.test(msg.text())) errors.push(msg.text())
  })
  page.setDefaultTimeout(25000)
  await page.goto(url.href)
  return page
}

async function start(page: Page, button = '#ready') {
  // Capture each client's initial HUD before waiting for its partner to render.
  const [, initial] = await Promise.all([
    page.click(button),
    page.waitForFunction(
      () => {
        if (document.getElementById('hud')!.hidden) return
        return ['hp', 'ep', 'kills'].map((id) => document.getElementById(id)?.textContent)
      },
      undefined,
      { polling: 50 },
    ),
  ])
  assert.deepEqual(await initial.jsonValue(), ['100', '100', '0'])
  // A stale pause prompt can survive in the DOM until the first frame.
  // Don't click it if the ready gesture has already captured the pointer.
  await page.waitForSelector('#game[data-draws]')
  const needsFocus = await page.evaluate(
    () => !document.pointerLockElement && !document.getElementById('resume')!.hidden,
  )
  if (needsFocus) await page.click('#focus')
  await page.waitForSelector('#resume', { state: 'hidden' })
}

async function cooldown(page: Page, action: string) {
  await page.waitForFunction(
    (id) => document.getElementById(id)?.textContent?.endsWith(' s'),
    'cooldown-' + action,
    { timeout: 5000 },
  )
}

async function defeat(page: Page) {
  await page.waitForFunction(
    () => document.getElementById('phase')?.textContent === 'Niederlage',
    undefined,
    { timeout: 45000 },
  )
}

async function reportFrameRate(page: Page) {
  const fps = await page.evaluate(async () => {
    const start = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
    let frames = 0,
      now = start
    do {
      now = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
      frames++
    } while (now - start < 8000)
    return (frames * 1000) / (now - start)
  })
  console.log(`Solo, 900 × 540, erste 8 Sekunden im Kampf, Ø ${fps.toFixed(1)} rAF/s`)
}

async function fight(a: Page) {
  await a.mouse.down({ button: 'right' })
  await a.mouse.up({ button: 'right' })
  await cooldown(a, 'pull')
  await a.waitForTimeout(500)
  await a.keyboard.press('f')
  await cooldown(a, 'push')
  await a.waitForTimeout(400)
  await a.keyboard.press('e')
  await cooldown(a, 'cut')
  await a.waitForFunction(() => Number(document.getElementById('kills')?.textContent) > 0)
  await a.keyboard.down('Shift')
  await a.keyboard.down('w')
  await a.mouse.move(60, 35)
  await a.keyboard.press('ControlLeft')
  await cooldown(a, 'dash')
  await a.keyboard.up('w')
  await a.keyboard.up('Shift')
  await defeat(a)
}

async function jumpAndFight(page: Page) {
  // The HUD can reappear before the first frame of the rematch. Ignore
  // stale coordinates from the previous defeat before timing the jump.
  await page.waitForFunction(() => {
    const { z, grounded, life } = document.getElementById('game')!.dataset
    return Number(z) === -4 && grounded === 'true' && Number(life) === 100
  })
  // Read the server-confirmed position from the stats view. Drive only keyboard and mouse.
  await page.keyboard.down('Shift')
  await page.keyboard.down('a')
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.z) < -4.05)
  await page.keyboard.press('Space')
  await page.waitForFunction((edge) => {
    const { z, grounded } = document.getElementById('game')!.dataset
    return grounded === 'false' && Number(z) < edge
  }, WALKWAY.far)
  await page.keyboard.up('a')
  await page.waitForFunction((level) => {
    const { y, grounded } = document.getElementById('game')!.dataset
    return grounded === 'true' && Math.abs(Number(y) - level) < 0.05
  }, WALKWAY.height)
  await page.keyboard.down('d')
  await page.waitForFunction(() => Number(document.getElementById('game')!.dataset.z) > -5)
  await page.keyboard.up('d')
  await page.keyboard.up('Shift')
  await page.mouse.down({ button: 'right' })
  await page.mouse.up({ button: 'right' })
  await cooldown(page, 'pull')
  await page.waitForTimeout(500)
  for (const step of [1, 2, 3, 4, 5, 6]) {
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForFunction(
      (stage) => document.getElementById('combo')?.textContent === stage,
      step + ' / 6',
      { timeout: 3000 },
    )
    await page.waitForTimeout(140)
  }
  await page.waitForFunction(() => Number(document.getElementById('kills')?.textContent) > 0)
}

// Observe public stats frames only. Both clients use the regular mouse and keyboard.
async function draftInDuo(a: Page, b: Page) {
  const pages = [a, b]
  await Promise.all(
    pages.map(async (page, index) => {
      await page.waitForFunction(() => document.getElementById('xp')?.textContent === '0 / 100 XP')
      await page.keyboard.press('2')
      await page.waitForTimeout(200)
      for (let turn = 0; turn < 120; turn++) {
        const attacking = await page.evaluate(async (i) => {
          const s = await new Promise<Snapshot>((resolve) => {
            const canvas = document.getElementById('game')!
            const controller = new AbortController()
            canvas.addEventListener(
              'game-frame',
              (event: Event) => {
                const state = (event as CustomEvent<Snapshot>).detail
                if (!state.players) return
                controller.abort()
                resolve(state)
              },
              { signal: controller.signal },
            )
          })
          if (s.run?.nextWave) return false
          if (!s.enemies.length) return true
          const p = s.players[i]
          const sorted = s.enemies
            .slice()
            .sort((x, y) => Math.hypot(x.x - p.x, x.z - p.z) - Math.hypot(y.x - p.x, y.z - p.z))
          const e = sorted[i] ?? sorted[0]
          const yaw = Math.atan2(e.x - p.x, e.z - p.z),
            pitch = Math.atan2(2.112 - 1.805 - e.height, Math.hypot(e.x - p.x, e.z - p.z))
          window.dispatchEvent(
            new MouseEvent('mousemove', {
              buttons: 4,
              movementX: Math.round((yaw - p.yaw) / 0.0023),
              movementY: Math.round((pitch - p.pitch) / 0.0023),
            }),
          )
          return true
        }, index)
        if (!attacking) break
        await page.waitForTimeout(105)
        await page.mouse.down()
        await page.mouse.up()
        await page.waitForTimeout(170)
      }
      await page.waitForSelector('#powers .powerCard', { timeout: 3500 })
      assert.equal(await page.locator('#powers .powerCard').count(), 3)
      assert.equal(await page.evaluate(() => !!document.pointerLockElement), false)
    }),
  )
  await a.waitForTimeout(550)
  const loaded = await a.innerText('#combo')
  await a.click('[data-card=pull]')
  await a.waitForSelector('#powers', { state: 'hidden', timeout: 2500 })
  assert.equal(await a.innerText('#combo'), loaded)
  assert.ok(await b.isVisible('#powers'))
  await a.keyboard.press('k')
  await a.waitForSelector('#powers .slotCard', { timeout: 2000 })
  await a.keyboard.press('1')
  await a.keyboard.press('2')
  await a.waitForSelector('#powers', { state: 'hidden', timeout: 2000 })
  assert.equal(await a.innerText('#skill-pull kbd'), 'Q')
  assert.equal(await a.textContent('#weapon'), 'Pistole')
  await a.keyboard.press('q')
  await cooldown(a, 'pull')
  await b.waitForSelector('#powers', { state: 'hidden', timeout: 9500 })
  assert.match(await b.innerText('#level'), /2/)
  await b.waitForFunction(() => document.getElementById('clock')!.textContent!.includes('2 / 5'))
  console.log('✓ Drei Karten, Klick ohne Schuss, Pull auf Q, automatische Wahl und zweite Welle im Koop')
}

try {
  const a = await openClient()
  await start(a, '#solo')
  await Promise.all([fight(a), reportFrameRate(a)])
  await start(a)
  await jumpAndFight(a)
  await a.keyboard.press('Escape')
  await a.click('#quit')
  await a.waitForSelector('#home')
  console.log('✓ Solo, Pull, Push, Dimensionsschnitt, Dash, Niederlage und Neustart')
  console.log('✓ Sprint, Sprung auf den Laufweg, Landung und sechsstufige Katana-Kombo')

  // The legacy traversal scenario relies on the original spawn next to the ramp.
  // Use the normal five-wave room for all two-browser scenarios.
  url.searchParams.delete('classic')
  await a.goto(url.href)
  const b = await openClient()
  // The host and the guest can see different lighting in the same room.
  const hostLook = await a.getAttribute('html', 'data-look')
  const guestLook = hostLook === 'a' ? 'b' : 'a'
  await b.click(`#lighting a[data-look="${guestLook}"]`)
  await b.waitForSelector(`#lighting a[data-look="${guestLook}"][aria-current="true"]`)
  assert.equal(new URL(b.url()).searchParams.get('look'), guestLook)
  await a.click('#create')
  await a.waitForSelector('#roomCode')
  const code = await a.innerText('#roomCode')
  assert.equal(new URL(a.url()).hash, '#' + code)
  await b.click('#enter')
  await b.fill('#code', 'falsch')
  await b.click('button[type=submit]')
  await b.waitForSelector('#error')
  await b.fill('#code', code.toLowerCase())
  await b.click('button[type=submit]')
  await b.waitForSelector('#lobby')
  await a.click('#ready')
  await a.waitForFunction(() => document.getElementById('readyText')?.textContent === 'Bereit')
  await b.click('#leave')
  await a.waitForFunction(
    () => !document.pointerLockElement && document.getElementById('count')?.textContent === '1 / 4',
  )
  assert.equal(new URL(a.url()).searchParams.has('look'), false)
  await b.goto(a.url())
  await b.waitForSelector('#lobby')
  assert.equal(await b.getAttribute('html', 'data-look'), guestLook)
  assert.equal(await a.getAttribute('html', 'data-look'), hostLook)
  console.log('✓ Abendrot und Mondlicht im selben Raum, Auswahl beim Wiedereinstieg erhalten')
  console.log('✓ Code, Abbruch vor dem Start und Einladung im selben Tab')

  await Promise.all([start(a), start(b)])
  for (const page of [a, b]) {
    assert.equal(await page.textContent('#waveTitle'), 'ROUND 1')
    assert.equal(await page.textContent('#markCount'), '0')
    assert.equal(await page.locator('#route').count(), 0)
    assert.equal(await page.innerText('.powerBadge kbd'), 'K')
  }
  await a.keyboard.press('m')
  await a.waitForSelector('#valleyMap', { state: 'visible', timeout: 3000 })
  await a.keyboard.press('m')
  await a.waitForSelector('#valleyMap', { state: 'hidden', timeout: 3000 })
  for (const page of [a, b]) {
    for (const name of ['pull', 'core', 'cut'])
      assert.equal(await page.innerText('#cooldown-' + name), 'Gesperrt')
  }
  await a.keyboard.press('e')
  await b.keyboard.press('q')
  await a.waitForTimeout(150)
  assert.equal(await a.innerText('#cooldown-cut'), 'Gesperrt')
  assert.equal(await b.innerText('#cooldown-core'), 'Gesperrt')
  await Promise.all(
    [a, b].map(async (page) => {
      await page.keyboard.press('f')
      await cooldown(page, 'push')
    }),
  )
  await Promise.all([defeat(a), defeat(b)])
  assert.equal(await a.innerText('#result'), await b.innerText('#result'))
  await Promise.all([start(a), start(b)])
  await draftInDuo(a, b)
  await b.close()
  await a.waitForFunction(() => document.getElementById('hint')?.textContent?.includes('getrennt'))
  await a.click('#leave')
  await a.waitForSelector('#home')
  assert.deepEqual(errors, [])
  console.log('✓ Duo, Startkräfte, Stoß, Revanche und Partnerverlust')
} finally {
  await Promise.allSettled(browsers.map((b) => b.close()))
}

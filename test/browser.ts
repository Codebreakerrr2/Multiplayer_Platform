import { strict as assert } from 'node:assert'
import { chromium, type Browser, type Page } from 'playwright-core'

// No shared browser profile, injected game state or test-only server commands.
const url = process.argv[2] ?? 'http://127.0.0.1:3000/'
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
  page.setDefaultTimeout(25000)
  await page.goto(url)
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
  if (await page.isVisible('#focus')) await page.click('#focus')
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
  await a.mouse.down()
  await a.mouse.up()
  await cooldown(a, 'push')
  await a.waitForTimeout(400)
  await a.keyboard.press('e')
  await cooldown(a, 'cut')
  await a.waitForFunction(() => Number(document.getElementById('kills')?.textContent) > 0)
  await a.keyboard.down('Shift')
  await a.keyboard.down('w')
  await a.mouse.move(60, 35)
  await a.keyboard.press('Space')
  await cooldown(a, 'dash')
  await a.keyboard.up('w')
  await a.keyboard.up('Shift')
  await defeat(a)
}

try {
  const a = await openClient()
  await start(a, '#solo')
  await Promise.all([fight(a), reportFrameRate(a)])
  await start(a)
  await a.keyboard.press('Escape')
  await a.click('#quit')
  await a.waitForSelector('#home')
  console.log('✓ Solo, Pull, Push, Raumriss, Dash, Niederlage und Neustart')

  const b = await openClient()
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
    () => !document.pointerLockElement && document.getElementById('count')?.textContent === '1 / 2',
  )
  await b.goto(a.url())
  await b.waitForSelector('#lobby')
  console.log('✓ Code, Abbruch vor dem Start und Einladung im selben Tab')

  await Promise.all([start(a), start(b)])
  await a.keyboard.press('q')
  await cooldown(a, 'core')
  await b.keyboard.press('e')
  await cooldown(b, 'cut')
  await Promise.all(
    [a, b].map((p) => p.waitForFunction(() => Number(document.getElementById('kills')?.textContent) > 0)),
  )
  await Promise.all([defeat(a), defeat(b)])
  assert.equal(await a.innerText('#result'), await b.innerText('#result'))
  await Promise.all([start(a), start(b)])
  await b.close()
  await a.waitForFunction(() => document.getElementById('hint')?.textContent?.includes('getrennt'))
  await a.click('#leave')
  await a.waitForSelector('#home')
  assert.deepEqual(errors, [])
  console.log('✓ Duo, Tiefpunkt, gemeinsamer Abschuss, Revanche und Partnerverlust')
} finally {
  await Promise.allSettled(browsers.map((b) => b.close()))
}

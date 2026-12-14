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
  page.on('pageerror', err => errors.push(err.message))
  page.setDefaultTimeout(25000)
  await page.goto(url)
  return page
}

async function start(a: Page, b: Page) {
  await a.click('#ready')
  await b.click('#ready')
  await Promise.all([a, b].map(p => p.waitForSelector('#hud')))
}

try {
  const a = await openClient(), b = await openClient()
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
  await a.waitForFunction(() => !document.pointerLockElement && document.getElementById('count')?.textContent === '1 / 2')
  await b.goto(a.url())
  await b.waitForSelector('#lobby')
  console.log('✓ Code, Abbruch vor dem Start und Einladung im selben Tab')

  await start(a, b)
  await a.keyboard.press('q')
  await b.mouse.down()
  await Promise.all([
    a.waitForFunction(() => document.getElementById('ep')?.textContent === '0'),
    ...[a, b].map(p => p.waitForFunction(() => /^17 /.test(document.getElementById('remaining')?.textContent ?? ''))),
  ])
  await b.mouse.up()
  await b.keyboard.press('r')
  await b.waitForFunction(() => document.getElementById('ammo')?.textContent === '18')
  await a.keyboard.down('Shift')
  await a.keyboard.down('w')
  await a.mouse.move(60, 35)
  await a.keyboard.up('w')
  await a.keyboard.up('Shift')
  console.log('✓ Tiefpunkt, bestätigter Abschuss und Nachladen')

  await Promise.all([a, b].map(p => p.waitForFunction(() =>
    document.getElementById('phase')?.textContent === 'Niederlage', undefined, {timeout: 40000})))
  await start(a, b)
  assert.equal(await a.innerText('#hp'), '100')
  assert.equal(await a.innerText('#ep'), '40')
  await b.close()
  await a.waitForFunction(() => document.getElementById('hint')?.textContent?.includes('getrennt'))
  await a.click('#leave')
  await a.waitForSelector('#home')
  assert.deepEqual(errors, [])
  console.log('✓ Niederlage, Revanche, Partnerverlust und Rückkehr ins Hauptmenü')
} finally {
  await Promise.allSettled(browsers.map(b => b.close()))
}

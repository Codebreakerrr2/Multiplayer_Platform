import { strict as assert } from 'node:assert'
import { chromium, type Browser, type Page } from 'playwright-core'

const url = new URL(process.argv[2] ?? 'http://127.0.0.1:3014')
url.searchParams.set('stats', '1')
const browsers: Browser[] = [],
  pages: Page[] = [],
  errors: string[] = []
const capture = process.env.SQUAD_CAPTURE
async function open() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
    args: ['--enable-unsafe-swiftshader', '--disable-renderer-backgrounding'],
  })
  browsers.push(browser)
  const p = await browser.newPage({
    viewport: pages.length === 0 ? { width: 1280, height: 720 } : { width: 960, height: 540 },
  })
  pages.push(p)
  p.setDefaultTimeout(45000)
  p.on('pageerror', (error) => errors.push(error.message))
  p.on('console', (m) => {
    if (m.type() === 'error' && /shader|WebGL|effect compilation/i.test(m.text())) errors.push(m.text())
  })
  await p.goto(url.href)
  await p.click('#settings')
  await p.selectOption('#quality', 'low')
  await p.click('#close')
  if (pages.length === 1) await p.click('#create')
  else {
    await p.click('#enter')
    await p.fill('#code', await pages[0].innerText('#roomCode'))
    await p.click('button[type=submit]')
  }
  await p.waitForSelector('#lobby')
}
try {
  for (let i = 0; i < 4; i++) await open()
  const host = pages[0]
  await Promise.all(
    pages.map(async (p) => {
      await p.waitForFunction(() => document.querySelector('#count')?.textContent === '4 / 4')
      await p.waitForSelector('#ready:enabled')
    }),
  )
  await Promise.all(pages.slice(1).map((p) => p.click('#ready')))
  await host.waitForFunction(() => document.querySelectorAll('#roster .ready').length === 3)
  if (capture) await host.screenshot({ path: capture + '-Lobby.jpg', quality: 94 })
  console.log('✓ Four occupied lobby seats and three ready guests')
  await host.click('#ready')
  await Promise.all(
    pages.map(async (p, i) => {
      await p.waitForSelector('#game[data-heroes="4"]')
      await p.waitForFunction(() => !document.querySelector<HTMLElement>('#hud')!.hidden)
      if (await p.isVisible('#focus')) await p.click('#focus')
      assert.equal(await p.getAttribute('#game', 'data-watching'), String(i + 1))
      assert.deepEqual(
        await p.locator('#ally > div:visible b').allTextContents(),
        ['S1', 'S2', 'S3', 'S4'].filter((_, j) => i !== j),
      )
      assert.equal(await p.locator('#ally meter:visible').count(), 3)
    }),
  )
  console.log('✓ Four rendered heroes and three teammate health bars on every client')
  await Promise.all(pages.map((p, i) => p.keyboard.down(i ? 'w' : 's')))
  await host.waitForTimeout(475)
  await Promise.all(pages.map((p, i) => p.keyboard.up(i ? 'w' : 's')))
  await host.waitForFunction(() => document.querySelectorAll('.partnerTag:not([hidden])').length === 3)
  if (capture) await host.screenshot({ path: capture + '-Spiel.jpg', quality: 95 })
  console.log('✓ All three teammate tags in view')
  await pages[3].keyboard.press('f')
  await pages[3].waitForFunction(() => document.getElementById('cooldown-push')?.textContent?.endsWith(' s'))
  await pages[1].close()
  await host.waitForSelector('#game[data-heroes="3"]')
  assert.equal(await host.locator('#ally meter:visible').count(), 2)
  await pages[2].close()
  await host.waitForSelector('#game[data-heroes="2"]')
  assert.deepEqual(await host.locator('#ally > div:visible b').allTextContents(), ['S4'])
  await pages[3].close()
  await host.waitForSelector('#lobby')
  await host.waitForFunction(() => document.querySelector('#count')?.textContent === '1 / 4')
  assert.deepEqual(errors, [])
  console.log('✓ Fourth seat input, stable colors and slots on departure, return to lobby')
} finally {
  if (errors.length) console.error(errors)
  await Promise.allSettled(browsers.map((b) => b.close()))
}

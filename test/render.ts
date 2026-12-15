import { chromium } from 'playwright-core'

const url = new URL(process.argv[2] ?? 'http://127.0.0.1:3000/')
url.searchParams.set('stats', '1')
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-renderer-backgrounding'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (err) => console.error(err))
  await page.goto(url.href)
  if (process.argv[3] === 'high') {
    await page.click('#settings')
    await page.selectOption('#quality', 'high')
    await page.click('#close')
  }
  await page.click('#solo')
  await page.waitForSelector('#game[data-draws]')
  if (await page.isVisible('#focus')) await page.click('#focus')
  await page.keyboard.press('q')
  await page.keyboard.down('f')
  await page.keyboard.press('Space')
  const report = await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game')!
    const gl = canvas.getContext('webgl2')!
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unbekannt'
    const start = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
    let last = start,
      draws = 0,
      enemies = 0,
      triangles = 0
    const frames: number[] = []
    while (last - start < 12000 && !document.getElementById('hud')!.hidden) {
      const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
      frames.push(now - last)
      last = now
      draws = Math.max(draws, Number(canvas.dataset.draws))
      enemies = Math.max(enemies, Number(canvas.dataset.enemies))
      triangles = Math.max(triangles, Number(canvas.dataset.triangles))
    }
    frames.sort((a, b) => a - b)
    return {
      renderer,
      width: canvas.width,
      height: canvas.height,
      frames: frames.length,
      seconds: (last - start) / 1000,
      fps: (1000 * frames.length) / (last - start),
      p95ms: frames[Math.floor(frames.length * 0.95)],
      draws,
      enemies,
      triangles,
      kills: document.getElementById('kills')!.innerText,
    }
  })
  await page.keyboard.up('f')
  console.log(report)
} finally {
  await browser.close()
}

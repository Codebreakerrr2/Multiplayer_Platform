// Start the game server first, or pass an alternative base URL.
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://127.0.0.1:3000/'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
})
try {
  const page = await browser.newPage({ viewport: {width: 1280, height: 900} })
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  await page.goto(new URL('/art/insel/index.html', base).href)
  await page.waitForSelector('#png[href]', {timeout: 10000})
  const result = await page.evaluate(async () => {
    const atlas = await fetch('./atlas.json').then(r => r.json())
    const test = async (path,w,h) => {
      const img = new Image()
      img.src = path
      await img.decode()
      if (img.width !== w || img.height !== h) throw new Error('Size: '+path)
      return img
    }
    const size = atlas.cellSize
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d',{willReadFrequently:true})
    let count = 0
    for (const sheet of [...atlas.sprites,...atlas.props]) {
      const img = await test(sheet.file,size*sheet.columns,size*Math.ceil(sheet.frames/sheet.columns))
      for (let i=0;i<sheet.frames;i++) {
        ctx.clearRect(0,0,size,size)
        ctx.drawImage(img,-size*(i%sheet.columns),-size*Math.floor(i/sheet.columns))
        const data = ctx.getImageData(0,0,size,size).data
        let n = 0
        for (let j=3;j<data.length;j+=4) if (data[j]) {
          const pixel = (j-3)/4
          const x = pixel%size, y = Math.floor(pixel/size)
          if (x===0 || x===size-1 || y===0 || y===size-1) throw new Error('Crop: '+sheet.file)
          n++
        }
        if (n<100) throw new Error('Empty frame: '+sheet.file)
        count++
      }
    }
    for (const scene of atlas.scenes) {
      await test(scene.file,...atlas.stage)
      if (scene.foreground) await test(scene.foreground,...atlas.stage)
    }
    return {frames:count,scenes:atlas.scenes.length}
  })
  await page.selectOption('#subject','lena-lauf')
  await page.selectOption('#scene','flur')
  await page.waitForFunction(()=>document.querySelector('#png').href.endsWith('/lena-lauf.png'))
  await page.click('#play')
  assert.equal(await page.textContent('#play'),'Abspielen')
  await page.click('#flip')
  await page.locator('#stage').click({position:{x:317,y:322}})
  await page.keyboard.press('ArrowLeft')
  assert.deepEqual(errors,[])
  assert.equal(await page.isVisible('#error'),false)
  console.log('Island art checked',result)
} finally {
  await browser.close()
}

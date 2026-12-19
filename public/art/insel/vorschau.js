const get = id => document.getElementById(id)
const stage = get('stage'), ctx = stage.getContext('2d')
const scene = get('scene'), subject = get('subject')
const held = new Set(), cache = new Map()
const images = file => {
  if (!file) return Promise.resolve(null)
  if (!cache.has(file)) {
    const image = new Image()
    image.src = new URL(file, import.meta.url).href
    cache.set(file, image.decode().then(() => image))
  }
  return cache.get(file)
}
function error(e) {
  get('error').hidden = false
  get('error').textContent = 'Die Zeichenprobe braucht einen lokalen Webserver. ' + e.message
}
async function start() {
  const atlas = await fetch(new URL('./atlas.json', import.meta.url)).then(r => r.json())
  const {cellSize: size, scenes, props, sprites} = atlas
  const items = [...sprites, ...props]
  for (const s of scenes) scene.add(new Option(s.label, s.name))
  for (const s of items) subject.add(new Option(s.label, s.name))
  let x = 520, y, orientation = 1, elapsed = 0, prev = performance.now()
  let playing = true, state, serial = 0
  async function change(reset) {
    const id = ++serial
    const s = scenes[scene.selectedIndex], item = items[subject.selectedIndex]
    const [bg, front, art] = await Promise.all([s.file, s.foreground, item.file].map(images))
    if (serial !== id) return
    if (reset) {x = 520; y = s.footY}
    elapsed = 0
    state = {bg, front, art, item}
    get('png').href = art.src
    get('data').textContent = item.frames + (item.frames === 1 ? ' Bild' : ' Bilder · ' + item.fps + ' fps')
  }
  scene.onchange = () => change(true).catch(error)
  subject.onchange = () => change(false).catch(error)
  get('play').onclick = () => {
    playing = !playing
    get('play').textContent = playing ? 'Pause' : 'Abspielen'
  }
  get('flip').onclick = () => { orientation *= -1 }
  function place(e) {
    const r = stage.getBoundingClientRect()
    x = (e.clientX-r.left)*stage.width/r.width
    y = (e.clientY-r.top)*stage.height/r.height
  }
  stage.onpointerdown = e => { stage.setPointerCapture(e.pointerId); place(e) }
  stage.onpointermove = e => { if (stage.hasPointerCapture(e.pointerId)) place(e) }
  window.onkeydown = e => {
    if (e.target.matches('select,input') || !e.key.startsWith('Arrow')) return
    held.add(e.key)
    e.preventDefault()
  }
  window.onkeyup = e => held.delete(e.key)
  window.onblur = () => held.clear()
  const key = name => Number(held.has('Arrow'+name))
  function draw(now) {
    const dt = Math.min(0.08,(now-prev)/1000)
    prev = now
    if (playing) elapsed += dt
    const {bg,front,art,item} = state
    const k = Number(get('size').value)
    const dx = key('Right') - key('Left')
    if (dx) orientation = dx
    x = Math.max(0,Math.min(1280,x+dt*240*dx))
    y = Math.max(0,Math.min(720,y+dt*190*(key('Down')-key('Up'))))
    const frame = Math.floor(elapsed*item.fps) % item.frames
    ctx.drawImage(bg,0,0)
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(k*orientation,k)
    if (item.file.startsWith('sprites/')) {
      ctx.fillStyle = 'rgba(15,9,23,.32)'
      ctx.beginPath()
      ctx.ellipse(0,0,56,6,0,0,2*Math.PI)
      ctx.fill()
    }
    ctx.drawImage(art,(frame%item.columns)*size,Math.floor(frame/item.columns)*size,
      size,size,-item.anchor[0],-item.anchor[1],size,size)
    ctx.restore()
    if (front) ctx.drawImage(front,0,0)
    requestAnimationFrame(draw)
  }
  await change(true)
  requestAnimationFrame(draw)
}
start().catch(error)

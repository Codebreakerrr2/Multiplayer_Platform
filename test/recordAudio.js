;(() => {
  const files = new WeakMap()
  const buffers = new WeakMap()
  const clips = []
  const read = Response.prototype.arrayBuffer
  const decode = AudioContext.prototype.decodeAudioData
  const play = AudioBufferSourceNode.prototype.start
  Response.prototype.arrayBuffer = async function (...args) {
    const data = await Reflect.apply(read, this, args)
    if (new URL(this.url, location.href).pathname.startsWith('/audio/')) files.set(data, this.url)
    return data
  }
  AudioContext.prototype.decodeAudioData = async function (data, ...args) {
    const file = files.get(data)
    const buffer = await Reflect.apply(decode, this, [data, ...args])
    if (file) buffers.set(buffer, file.split('/').pop())
    return buffer
  }
  AudioBufferSourceNode.prototype.start = function (...args) {
    const result = Reflect.apply(play, this, args)
    const file = buffers.get(this.buffer)
    if (file) clips.push({ file, time: Date.now() / 1000 })
    return result
  }
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (destination, ...ports) {
    if (destination instanceof AudioDestinationNode && this.context instanceof AudioContext) {
      const feed = this.context.createMediaStreamDestination()
      Reflect.apply(connect, this, [feed])
      const recording = new MediaRecorder(feed.stream)
      const parts = []
      recording.ondataavailable = (ev) => parts.push(ev.data)
      const start = Date.now() / 1000
      Object.assign(window, {
        finishRecording: () =>
          new Promise((resolve) => {
            recording.onstop = async () =>
              resolve({ start, clips, data: Array.from(new Uint8Array(await new Blob(parts).arrayBuffer())) })
            recording.stop()
          }),
      })
      recording.start()
    }
    return Reflect.apply(connect, this, [destination, ...ports])
  }
})()

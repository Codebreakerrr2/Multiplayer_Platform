;(() => {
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
              resolve({ start, data: Array.from(new Uint8Array(await new Blob(parts).arrayBuffer())) })
            recording.stop()
          }),
      })
      recording.start()
    }
    return Reflect.apply(connect, this, [destination, ...ports])
  }
})()

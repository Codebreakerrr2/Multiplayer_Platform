// Wave six starts in Frostwacht. Camera position also covers the bus crossing.
export function weatherMode(wave: number | undefined, departing: boolean, eyeX: number) {
  if (!wave || departing) return 'dry'
  if (wave >= 6 || eyeX < -90) return 'snow'
  return wave === 5 ? 'storm' : 'dry'
}

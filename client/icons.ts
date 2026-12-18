export const paths = {
  black: 'M14 2C16 9 5 7 6 16L3 13Q3 22 12 22T19 8L16 13Q18 7 14 2ZM12 13Q6 21 12 22Q18 21 12 13Z',
  fire: 'M12 2c1 6-5 7-4 12-2-1-2-3-2-4-5 9 2 12 6 12 10 0 11-11 0-20ZM12 14c-2 2-4 6 0 8 4-2 2-6 0-8Z',
  blood: 'M3 3Q19 9 12 21Q5 9 21 3M3 16Q12 4 21 16M5 21Q12 11 19 21',
  lightning: 'M14 2 4 14h7l-1 8 10-13h-7zM4 5l2 1m13 11 2 1M3 19l2-1M19 4l2-1',
  blade: 'M3 21l5-5m-2-3 5 5m-3-4L21 2c-1 6-5 10-11 14m-5 1 2 2',
  play: 'M6 4v16l14-8z',
  skull: 'M6 17a9 9 0 1 1 12 0l-1 4H7z M12 18v3 M7 11l2 1m8-1-2 1',
  push: 'M3 9l5 3-5 3M8 5l8 7-8 7M14 2q13 10 0 20',
  pull: 'M2 5l6 7-6 7M22 5l-6 7 6 7M12 2v5m0 10v5M7 2l2 3m6 0 2-3',
  cut: 'M2 20 18 2l-5 9 9-7L6 22l5-9z',
  core: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M3 13Q-4 23 12 15T21 9',
  dash: 'M2 9h6m-2 6H2m8-11 6 8-6 8m6-16 6 8-6 8',

  sound: 'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 4q8 8 0 16',
  muted: 'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  contract: 'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',
  pin: 'M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 0 1 15 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  plus: 'M4 12h16M12 4v16',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  back: 'M20 12H4l7-7m0 14-7-7',
  copy: 'M9 9h12v12H9z M5 15H3V3h12v2',
  check: 'm4 12 5 5L21 5',
  close: 'm5 5 14 14m0-14L5 19',
  team: 'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M1 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1 M16 4a4 4 0 0 1 0 8m2 2q5 1 5 6',
  keyboard: 'M1 5h22v14H1z M5 9h.4m3 0h.4m3 0h.4m3 0h.4m3 0h.4M5 12h.4m3 0h.4m3 0h.4m3 0h.4m3 0h.4M8 15.5h8',
  sliders:
    'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
}
export function icon(name: keyof typeof paths) {
  return `<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
}
if (typeof document !== 'undefined')
  document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    el.innerHTML = icon(el.dataset.icon as keyof typeof paths)
  })

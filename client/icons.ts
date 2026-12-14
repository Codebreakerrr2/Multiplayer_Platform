const paths = {
  sound:'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 4q8 8 0 16',
  muted:'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  contract:'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',
  pin:'M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 0 1 15 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  plus:'M4 12h16M12 4v16',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  back:'M20 12H4l7-7m0 14-7-7',
  copy:'M9 9h12v12H9z M5 15H3V3h12v2',
  check:'m4 12 5 5L21 5',
  close:'m5 5 14 14m0-14L5 19',
  team:'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M1 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1 M16 4a4 4 0 0 1 0 8m2 2q5 1 5 6',
  keyboard:'M1 5h22v14H1z M5 9h.4m3 0h.4m3 0h.4m3 0h.4m3 0h.4M5 12h.4m3 0h.4m3 0h.4m3 0h.4m3 0h.4M8 15.5h8',
  sliders:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
}
export function icon(name: keyof typeof paths) {
  return `<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
}
document.querySelectorAll<HTMLElement>('[data-icon]').forEach(el => {
  el.innerHTML = icon(el.dataset.icon as keyof typeof paths)
})

import { heroFilms, installFilm } from './playback'
import wattlebendStream from './wattlebend-stream.json'

const root = document.querySelector<HTMLElement>('.theatre')!
const video = root.querySelector<HTMLVideoElement>('video')!
const start = root.querySelector<HTMLButtonElement>('.start-film')!
const from = root.querySelector<HTMLElement>('.cue')!
const jumps = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-section]'))
const copy = root.querySelector<HTMLButtonElement>('.copy')!
const status = root.querySelector<HTMLElement>('.notice')!
const words = document.querySelector<HTMLDetailsElement>('#transcript')!
const { route, stream } =
  root.dataset.filmKey === 'overview'
    ? heroFilms.overview
    : root.dataset.filmKey === 'wattlebend'
      ? { route: '/wattlebend', stream: wattlebendStream }
      : heroFilms.redwood
const player = installFilm(root, video, stream)
let active: HTMLAnchorElement
let cue = 0
let started = false
let timeout = 0
const lookup = (time: number) =>
  jumps.findLast((link) => Number(link.dataset.seconds) <= time + 0.01) ?? jumps[0]

function select(link: HTMLAnchorElement) {
  if (active === link) return
  active?.removeAttribute('aria-current')
  active = link
  link.setAttribute('aria-current', 'true')
}

function readLink() {
  const hash = location.hash.slice(1)
  if (hash === 'transcript') words.open = true
  const jump = jumps.find((link) => link.dataset.section === hash)
  const time = /^t=\d{1,3}$/.test(hash) ? Number(hash.slice(2)) : NaN
  // The final second of an ended film always returns to its beginning.
  if (!jump && !Number.isFinite(time) && active) return
  cue = jump
    ? Number(jump.dataset.seconds)
    : time > 0 && time < Number(root.dataset.length) - 1
      ? time
      : 0
  select(jump ?? lookup(cue))
  if (started) {
    video.currentTime = cue
    return
  }
  const stamp = Math.floor(cue / 60) + ':' + String(Math.floor(cue % 60)).padStart(2, '0')
  const label = cue ? 'Play from ' + stamp + ' · ' + active.lastChild!.textContent : 'Play film'
  from.hidden = !cue
  from.textContent = label
  start.setAttribute('aria-label', label)
}

function go(seconds: number) {
  started = true
  start.hidden = true
  from.hidden = true
  video.controls = true
  player.play(seconds)
  const rect = video.getBoundingClientRect()
  if (rect.top < -4 || rect.bottom > innerHeight + 4) video.scrollIntoView({ block: 'center' })
  video.focus({ preventScroll: true })
}

video.addEventListener('timeupdate', () => {
  if (!started || player.seeking()) return
  select(lookup(video.currentTime))
})
video.addEventListener('ended', () => {
  started = false
  start.hidden = false
  start.setAttribute('aria-label', 'Replay film')
  video.controls = false
  cue = 0
  select(jumps[0])
  history.replaceState(null, '', location.pathname)
})
start.addEventListener('click', () => go(cue))
jumps.forEach((link) => {
  link.href = '#' + link.dataset.section
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    history.replaceState(null, '', link.hash)
    select(link)
    go(Number(link.dataset.seconds))
  })
})
copy.hidden = false
copy.addEventListener('click', async () => {
  const url = new URL(route + '#' + active.dataset.section, location.origin).href
  window.clearTimeout(timeout)
  try {
    await navigator.clipboard.writeText(url)
    status.textContent = 'Chapter link copied.'
  } catch {
    status.textContent = url
    const selection = window.getSelection()
    selection?.selectAllChildren(status)
  }
  timeout = window.setTimeout(() => {
    status.textContent = ''
  }, 12000)
})
document.querySelector('.media-links a[href="#transcript"]')!.addEventListener('click', () => {
  words.open = true
})
window.addEventListener('hashchange', readLink)
window.addEventListener('pagehide', (event) => {
  if (event.persisted) video.pause()
  else player.stop()
})
readLink()
start.hidden = false
video.controls = false

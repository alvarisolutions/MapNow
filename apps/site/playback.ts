import { openFragments } from './fragments'
import defaultIndex from './stream.json'
import overviewIndex from './overview-stream.json'

export const heroFilms = {
  overview: {
    base: '/story/MapNow-In-Minutes',
    title: 'MapNow in 59 seconds',
    stream: overviewIndex,
    route: '/overview',
  },
  redwood: {
    base: '/story/MapNow-Redwood-Road',
    title: 'Generate report maps in minutes',
    stream: defaultIndex,
    route: '/watch',
  },
}

// The modal and standalone player share one native control surface. All
// requests stay on this origin. A lost connection may retry once per selection.
export function installFilm(root: HTMLElement, video: HTMLVideoElement, index = defaultIndex) {
  const controller = new AbortController()
  const { signal } = controller
  const error = root.querySelector<HTMLElement>('.play-error')!
  const chapterLink = root.querySelector<HTMLAnchorElement>('[data-chapters]')
  const chapterPath = chapterLink?.pathname
  const original = video.getAttribute('src') || video.querySelector('source')!.src
  let selected = false
  let stream: ReturnType<typeof openFragments>
  let pending: number | undefined
  let retry = 0
  let retried = false
  let wanted = false
  let attempt = 0
  let at = 0
  error.hidden = true
  function clear() {
    window.clearTimeout(retry)
  }
  function seek() {
    if (pending === undefined || !video.readyState) return
    const value = pending
    pending = undefined
    if (Math.abs(value - video.currentTime) > 0.015) video.currentTime = value
  }
  function fail() {
    if (signal.aborted) return
    clear()
    if (stream) {
      const next = pending ?? (video.error ? at : video.currentTime)
      const resume = wanted || !video.paused
      stream.stop()
      stream = undefined
      ++attempt
      video.src = original
      video.load()
      if (resume) start(next)
      else pending = next
      return
    }
    if (!retried && wanted && (!video.error || video.error.code === MediaError.MEDIA_ERR_NETWORK)) {
      retried = true
      const next = pending ?? at
      video.load()
      start(next)
    } else {
      error.hidden = false
      wanted = false
    }
  }
  function schedule() {
    clear()
    if (wanted && !signal.aborted && (video.readyState < 3 || video.seeking)) {
      // The section reader owns timeouts while its bytes are arriving.
      retry = window.setTimeout(() => (stream?.reading() ? schedule() : fail()), 16000)
    }
  }
  function start(seconds: number) {
    const id = ++attempt
    at = pending = seconds
    error.hidden = true
    wanted = true
    if (!selected) {
      selected = true
      stream = openFragments(video, () => pending ?? video.currentTime, fail, index, 'story')
    }
    seek()
    stream?.fill()
    schedule()
    video.play().catch((reason: DOMException) => {
      if (signal.aborted || id !== attempt || reason.name === 'AbortError') return
      clear()
      if (reason.name === 'NotAllowedError') {
        video.controls = true
        video.focus({ preventScroll: true })
      } else if (!video.error) fail()
    })
  }
  video.addEventListener('loadedmetadata', seek, { signal })
  video.addEventListener('error', fail, { signal })
  video.addEventListener('waiting', schedule, { signal })
  video.addEventListener('stalled', schedule, { signal })
  video.addEventListener(
    'playing',
    () => {
      clear()
      wanted = true
      error.hidden = true
    },
    { signal },
  )
  video.addEventListener(
    'pause',
    () => {
      if (!video.error && !video.seeking) {
        clear()
        wanted = false
      }
    },
    { signal },
  )
  video.addEventListener(
    'timeupdate',
    () => {
      if (pending !== undefined || video.seeking) return
      at = video.currentTime
      if (chapterLink && chapterPath) {
        const time = Math.floor(at)
        chapterLink.href = time > 0 && !video.ended ? chapterPath + '#t=' + time : chapterPath
      }
    },
    { signal },
  )
  return {
    play(seconds: number) {
      retried = false
      if (video.error) video.load()
      start(seconds)
    },
    stop() {
      clear()
      controller.abort()
      stream?.stop()
      video.pause()
    },
    seeking() {
      return pending !== undefined || video.seeking
    },
  }
}

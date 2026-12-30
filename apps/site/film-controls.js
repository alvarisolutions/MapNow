// File-safe product tour. A deep link selects a chapter without playing until the viewer asks.
export function setupTour(clipLabel, openTour) {
  const find = (s) => document.querySelector(s)
  const video = find('video')
  const original = video.getAttribute('src')
  let stream
  let lastTime = 0
  const jumps = Array.from(document.querySelectorAll('.jump'))
  const start = find('.start')
  const share = find('.share')
  const notice = find('.notice')
  const copy = find('.copy-url')
  const clip = find('.save-clip')
  const help = find('.buffering')
  const shortFilm = find('.short-film')
  const byId = (slug) => jumps.find((link) => link.dataset.slug === slug)
  const mediaUrl = (slug) => 'https://mapnow-five.vercel.app/films#' + slug
  let active
  let playing = false
  let pending
  const endMessage = 'End of the tour. Choose a chapter to replay it.'
  let timeOut
  let helpTimer
  let retryTimer
  let retried = false
  function announce(value) {
    clearTimeout(timeOut)
    notice.textContent = value
    timeOut = setTimeout(() => {
      notice.textContent = ''
    }, 4500)
  }
  function clearEnd() {
    if (notice.textContent !== endMessage) return
    clearTimeout(timeOut)
    notice.textContent = ''
  }
  function display(link) {
    if (active === link) return
    for (const entry of jumps) entry.removeAttribute('aria-current')
    active = link
    link.setAttribute('aria-current', 'true')
    find('#current').textContent = link.dataset.label
    find('#summary').textContent = link.dataset.description
    clip.setAttribute('href', './tour/' + link.dataset.file + '.mp4')
    clip.setAttribute('aria-label', clipLabel + ', ' + link.querySelector('.topic').textContent)
    shortFilm.href = clip.href
    copy.hidden = true
    if (!playing) {
      video.poster = './tour/' + link.dataset.slug + '.webp'
      start.querySelector('span').textContent = link === jumps[0] ? 'Play tour' : 'Play from here'
      start.setAttribute('aria-label', 'Play from ' + link.dataset.label)
    }
  }
  function identify() {
    if (!playing || pending != null || video.seeking) return
    const now = video.currentTime
    lastTime = now
    const at = jumps.findLast((link) => Number(link.dataset.seconds) <= now + 0.015) || jumps[0]
    display(at)
  }
  function select(link, focusVideo = false) {
    clearWait()
    retried = false
    clearEnd()
    // On the final frame native WebKit can still have a pause queued, even
    // after its clock has reset to zero. Reset only while the old play is
    // still finishing. Normal replays keep the already buffered movie.
    if (
      !stream &&
      !video.paused &&
      (video.ended || (active === jumps.at(-1) && video.currentTime === 0))
    ) {
      video.load()
    }
    display(link)
    lastTime = pending = Number(link.dataset.seconds)
    start.hidden = true
    video.controls = true
    playing = true
    if (video.readyState >= 1) seek()
    play()
    stream?.fill()
    if (focusVideo) video.focus({ preventScroll: true })
  }
  function play() {
    const r = video.play()
    watchWait()
    if (r?.catch)
      r.catch((error) => {
        if (error.name === 'AbortError') return
        if (!video.error) announce('Press play on the video to continue.')
      })
  }
  function seek() {
    if (pending == null) return
    video.currentTime = pending
    pending = null
  }
  // Some interrupted range requests hold the last picture for over a minute.
  // Offer the smaller file first. Only retry once, while playback is requested
  // and no new media bytes are arriving. Never restart a paused presentation.
  function waiting() {
    return !video.paused && !video.ended && !video.error && (video.seeking || video.readyState < 3)
  }
  function clearWait() {
    clearTimeout(helpTimer)
    clearTimeout(retryTimer)
    helpTimer = retryTimer = undefined
    if (help.contains(document.activeElement)) video.focus({ preventScroll: true })
    help.hidden = true
  }
  // Preserve the selected chapter when a browser cannot load a bounded
  // request. The full, directly playable MP4 and individual clips remain
  // available even if a CDN ignores Range or MediaSource rejects a buffer.
  function useOriginal() {
    if (!stream) return
    const resume = !video.paused || (playing && video.error)
    pending = pending ?? (video.error ? lastTime : video.currentTime)
    stream.stop()
    stream = undefined
    clearWait()
    video.src = original
    video.load()
    if (resume) play()
  }
  function retry() {
    pending = pending ?? video.currentTime
    retried = true
    clearWait()
    video.poster = './tour/' + active.dataset.slug + '.webp'
    if (stream) return useOriginal()
    video.load()
    play()
  }
  function progress() {
    if (!helpTimer || retried || location.protocol === 'file:') return
    clearTimeout(retryTimer)
    retryTimer = setTimeout(() => {
      if (!waiting() || help.contains(document.activeElement)) return
      if (stream?.reading()) progress()
      else retry()
    }, 12000)
  }
  function watchWait() {
    if (!waiting()) return clearWait()
    if (helpTimer) return
    helpTimer = setTimeout(() => {
      if (waiting()) help.hidden = false
    }, 5500)
    progress()
  }
  function failed() {
    if (!video.error) return
    if (stream) return useOriginal()
    clearWait()
    find('.failure').hidden = false
    start.hidden = true
    video.controls = true
  }
  const locationLink = () => byId(location.hash.slice(1)) || jumps[0]
  find('.retry').addEventListener('click', retry)
  shortFilm.addEventListener('click', () => video.pause())
  for (const event of ['waiting', 'stalled', 'seeking', 'seeked', 'play', 'canplay', 'playing'])
    video.addEventListener(event, watchWait)
  video.addEventListener('progress', progress)
  video.addEventListener('pause', clearWait)
  video.addEventListener('error', failed)
  video.addEventListener('loadedmetadata', seek)
  video.addEventListener('playing', () => {
    clearEnd()
    playing = true
    start.hidden = true
    video.controls = true
  })
  video.addEventListener('timeupdate', identify)
  video.addEventListener('seeked', identify)
  video.addEventListener('ended', () => {
    if (!video.ended || video.seeking) return
    display(jumps.at(-1))
    announce(endMessage)
  })
  for (const link of document.querySelectorAll('.jump, [data-cue]')) {
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || video.error) return
      const selected = byId(link.dataset.slug || link.dataset.cue)
      if (!selected) return
      e.preventDefault()
      // Local file URLs work even where history replacement is restricted.
      try {
        history.replaceState(null, '', '#' + selected.dataset.slug)
      } catch {}
      select(selected, Boolean(link.dataset.cue))
      const rect = video.getBoundingClientRect()
      if (rect.top < 0 || rect.bottom > innerHeight) video.scrollIntoView({ block: 'start' })
    })
  }
  window.addEventListener('hashchange', () => {
    if (location.hash && !byId(location.hash.slice(1))) return
    if (playing) select(locationLink())
    else display(locationLink())
  })
  share.addEventListener('click', async () => {
    const url = mediaUrl(active.dataset.slug)
    try {
      await navigator.clipboard.writeText(url)
      announce('Chapter link copied.')
    } catch {
      copy.value = url
      copy.hidden = false
      copy.focus()
      copy.select()
      announce('Select and copy this chapter link.')
    }
  })
  start.addEventListener('click', () => select(active, true))
  display(locationLink())
  // Build the timeline from the embedded header while paused. A first
  // chapter click can then seek without requesting the rest of the tour.
  stream = openTour?.(video, () => pending ?? video.currentTime, useOriginal)
  video.preload = 'metadata'
  share.hidden = false
  if (!video.error) {
    video.controls = false
    start.hidden = false
  } else failed()
}

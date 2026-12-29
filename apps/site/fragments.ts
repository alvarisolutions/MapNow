interface FragmentIndex {
  name: string
  mime: string
  head: string
  bytes: number
  segments: number[][]
}

// Native range readers sometimes download the entire gap between chapters.
// Use small, independently decodable sections on compatible browsers. This
// leaves the original MP4 available for native playback, offline use and saving.
export function openFragments(
  video: HTMLVideoElement,
  time: () => number,
  fallback: () => void,
  index: FragmentIndex,
  directory: 'story' | 'tour',
  assemble?: (data: ArrayBuffer, first: number, last: number) => ArrayBuffer,
) {
  if (location.protocol === 'file:' || !window.MediaSource?.isTypeSupported?.(index.mime)) return
  const media = new MediaSource()
  const url = URL.createObjectURL(media)
  const controller = new AbortController()
  const { signal } = controller
  const parts = index.segments
  const count = parts.length - 1
  const duration = parts[count][0]
  const loaded = new Set<number>()
  let buffer: SourceBuffer | undefined
  let task: { first: number; last: number; stop: AbortController } | undefined
  let deferred: number | undefined

  function cancelRead() {
    const pending = task
    task = undefined
    pending?.stop.abort()
  }
  function stop() {
    if (signal.aborted) return
    controller.abort()
    cancelRead()
    URL.revokeObjectURL(url)
  }
  function useOriginal() {
    if (!signal.aborted) fallback()
  }
  async function read(first: number, last: number) {
    const stop = new AbortController()
    const from = parts[first][1]
    const to = parts[last + 1][1] - 1
    task = { first, last, stop }
    const deadline = window.setTimeout(() => stop.abort(), 11000)
    try {
      const res = await fetch('/' + directory + '/' + index.name, {
        headers: { Range: 'bytes=' + from + '-' + to },
        signal: stop.signal,
        credentials: 'omit',
        redirect: 'error',
      })
      if (
        res.status !== 206 ||
        res.headers.get('content-range') !== 'bytes ' + from + '-' + to + '/' + index.bytes
      ) {
        await res.body?.cancel()
        throw new Error('Section unavailable')
      }
      const data = await res.arrayBuffer()
      if (signal.aborted || task?.stop !== stop) return
      if (!buffer || data.byteLength !== to - from + 1) throw new Error('Incomplete section')
      buffer.appendBuffer(assemble ? assemble(data, first, last) : data)
      for (let i = first; i <= last; i++) loaded.add(i)
    } catch {
      if (task?.stop !== stop || signal.aborted || (video.paused && !video.seeking)) return
      // Firefox can cancel a prefetch before it dispatches pagehide. A lost
      // future section can wait until it is needed. Never switch files for it
      // while the viewer still has playable media and might be leaving.
      if (!video.seeking && video.readyState >= 3 && time() < parts[first][0]) deferred = first
      else useOriginal()
    } finally {
      window.clearTimeout(deadline)
      if (task?.stop === stop) task = undefined
    }
  }
  function fill() {
    if (video.paused && !video.seeking) {
      cancelRead()
      return
    }
    if (signal.aborted || !buffer || buffer.updating || media.readyState === 'closed') return
    const at = time()
    const current = Math.max(
      0,
      Math.min(
        count - 1,
        parts.findLastIndex(([t]) => t <= at + 0.0001),
      ),
    )
    if (task) {
      if (loaded.has(current) || (current >= task.first && current <= task.last)) return
      cancelRead()
    }
    // AAC and video samples can straddle a chapter by a fraction of a frame.
    // At exact chapter starts include the previous fragment for audio priming.
    if (current > 0 && at - parts[current][0] < 0.08 && !loaded.has(current - 1)) {
      void read(current - 1, loaded.has(current) ? current - 1 : current)
      return
    }
    for (let i = current; i < count && parts[i][0] <= at + 12; i++) {
      if (loaded.has(i)) continue
      if (video.paused && i > current + 1) return
      if (i === deferred && i > current && video.readyState >= 3) return
      deferred = undefined
      void read(i, i)
      return
    }
    if (loaded.has(count - 1) && at > duration - 12 && media.readyState === 'open') {
      try {
        media.endOfStream()
      } catch {
        useOriginal()
      }
    }
  }
  media.addEventListener(
    'sourceopen',
    () => {
      try {
        buffer = media.addSourceBuffer(index.mime)
        media.duration = duration
        buffer.addEventListener('updateend', fill, { signal })
        buffer.addEventListener('error', useOriginal, { signal })
        buffer.appendBuffer(Uint8Array.from(atob(index.head), (c) => c.charCodeAt(0)))
      } catch {
        useOriginal()
      }
    },
    { once: true, signal },
  )
  for (const event of ['timeupdate', 'seeking', 'pause', 'play', 'waiting']) {
    video.addEventListener(event, fill, { signal })
  }
  video.src = url
  return { stop, fill }
}

import index from './tour-stream.json'
import { openFragments } from './fragments'

// This tour also works as a regular, downloadable MP4. Each requested range
// contains interleaved video and audio. Reproduce FFmpeg's two track runs
// for MediaSource without decoding or re-encoding a single frame.
export function assembleTour(data: ArrayBuffer, first: number, last: number) {
  const encoded = new Uint8Array(data)
  const headers = index.headers.slice(first, last + 1).map((header) => atob(header))
  const result = new Uint8Array(headers.reduce((n, h) => n + h.length, encoded.length))
  let read = 0
  let write = 0
  for (let i = first; i <= last; i++) {
    const header = headers[i - first]
    for (let j = 0; j < header.length; j++) result[write++] = header.charCodeAt(j)

    const runs = index.runs[i]
    const length = index.segments[i + 1][1] - index.segments[i][1]
    let video = write
    let audio = write + runs.reduce((sum, n) => sum + Math.max(n, 0), 0)
    for (const n of runs) {
      const end = read + Math.abs(n)
      result.set(encoded.subarray(read, end), n > 0 ? video : audio)
      if (n > 0) video += n
      else audio -= n
      read = end
    }
    write += length
    if (audio !== write) throw new Error('Incomplete tour section')
  }
  if (read !== encoded.length || write !== result.length) throw new Error('Invalid tour length')
  return result.buffer
}

export function openTour(video: HTMLVideoElement, time: () => number, fallback: () => void) {
  return openFragments(video, time, fallback, index, 'tour', assembleTour)
}

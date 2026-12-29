import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { assembleTour } from '../apps/site/tour-media'
import index from '../apps/site/tour-stream.json'
import tour from '../apps/site/films.json'

test('the tour reproduces every indexed fragment of the approved MP4 without transcoding', () => {
  const file = readFileSync(new URL('../apps/site/public/tour/' + index.name, import.meta.url))
  const offsets = index.segments.map(([, pos]) => pos)
  assert.equal(index.name, tour.stem + '.mp4')
  assert.equal(createHash('sha256').update(file).digest('hex'), index.sha256)
  assert.equal(file.length, offsets.at(-1))
  assert.equal(index.headers.length + 1, offsets.length)
  const hash = createHash('sha256').update(Buffer.from(index.head, 'base64'))
  const range = (i: number, end: number) =>
    Uint8Array.from(file.subarray(offsets[i], offsets[end + 1])).buffer
  for (let i = 0; i < offsets.length - 1; i++) {
    assert(offsets[i + 1] > offsets[i] && offsets[i + 1] - offsets[i] < 1_100_000)
    const assembled = Buffer.from(assembleTour(range(i, i), i, i))
    assert.equal(assembled.toString('ascii', 4, 8), 'moof')
    hash.update(assembled)
  }
  assert.equal(hash.digest('hex'), index.fragmentsSha256)
  for (const { start } of tour.chapters.slice(1)) {
    const i = index.segments.findIndex(([at]) => start === at)
    assert(i > 0)
    // A jump primes the audio using the preceding section and the chosen one.
    const together = Buffer.from(assembleTour(range(i - 1, i), i - 1, i))
    const separate = [i - 1, i].map((n) => Buffer.from(assembleTour(range(n, n), n, n)))
    assert(together.equals(Buffer.concat(separate)))
  }
  assert.throws(() => assembleTour(range(0, 0).slice(0, -1), 0, 0))
})

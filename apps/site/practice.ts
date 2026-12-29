import { sheets } from './sheets'
import { all, find } from './navigation'

// Only this public illustration is schematic. Its inputs and outcomes are
// independently checked by scripts/example-assets.mjs against the real worker.
const scenarios = [
  [
    'A',
    '1.05 ha',
    'Baseline',
    'Prepare the first draft',
    '2.40 ha of works overlap 1.05 ha of mapped native vegetation.',
  ],
  [
    'B',
    '1.29 ha',
    '+0.24 ha',
    'Revise the works boundary',
    'A 30 m shift adds 0.24 ha of native overlap.',
  ],
  [
    'C',
    '0.19 ha',
    'Hold',
    'Ask an ecologist to check the gap',
    'Overlap withheld. Four other maps can proceed.',
  ],
]
const buttons = all<HTMLButtonElement>('[data-rev]')
let selected = 1
function revision(i: number) {
  selected = i
  const [key, value, change, heading, detail] = scenarios[i]
  buttons.forEach((btn, index) => btn.setAttribute('aria-pressed', String(index === i)))
  find('.field').dataset.design = key
  find('#pin-title').textContent = i === 2 ? 'Survey gap' : 'Native overlap'
  find('#pin-number').textContent = value
  find('#pin-change').textContent = change
  find('#scenario').textContent = heading
  find('#scenario-text').textContent = detail
  const sr = document.createElement('span')
  sr.className = 'sr-only'
  sr.textContent =
    'Revision ' + key + '. ' + (i === 2 ? 'Survey gap ' : 'Native overlap ') + value + '. '
  find('#scenario').prepend(sr)
  find('#native').setAttribute('width', String(131.25 + i * 30))
  find('.prior').setAttribute('x', i === 2 ? '30' : '0')
  const keys = all('.map-key span')
  keys[0].lastChild!.nodeValue = 'Works ' + key
  keys[1].lastChild!.nodeValue = 'Revision ' + (i === 2 ? 'B' : 'A')
  keys[2].lastChild!.nodeValue = i === 2 ? 'Survey gap' : 'Overlap'
}
buttons.forEach((button, i) => button.addEventListener('click', () => revision(i)))
find('.next').addEventListener('click', () => revision((selected + 1) % 3))
// Let a colleague open a shared example at the relevant revision, including on Back.
const exampleLinks = { '#example': 1, '#survey-gap': 2 } as const
for (const [hash, index] of Object.entries(exampleLinks)) {
  find('a[href="' + hash + '"]').addEventListener('click', () => {
    // Reopening the same link after using the A/B/C controls won't fire hashchange.
    if (location.hash === hash) revision(index)
  })
}
window.addEventListener('hashchange', () => {
  const hash = location.hash
  if (hash === '#example' || hash === '#survey-gap') revision(exampleLinks[hash])
})
revision(location.hash === '#survey-gap' ? 2 : 1)
const choices = all<HTMLButtonElement>('.chooser button')
choices.forEach((choice, i) =>
  choice.addEventListener('click', () => {
    const [id, title, copy] = sheets[i]
    const img = find<HTMLImageElement>('#preview')
    choices.forEach((btn) => btn.setAttribute('aria-pressed', String(choice === btn)))
    img.src = '/example/' + id + '.webp'
    img.alt = title + ' internal draft for fictional Example Road'
    find<HTMLAnchorElement>('.paper a').href = '/example/Example-Road-B.pdf#page=' + (i + 1)
    find('.paper strong').textContent = id + ' · ' + title
    find('.paper p').textContent = copy
  }),
)
find<HTMLImageElement>('#preview').addEventListener('error', () => {
  find('.paper p').textContent = 'This preview could not load. Open the example PDF to see the sheet.'
})
const video = find<HTMLVideoElement>('video')
const chapters = all('.chapters button')
for (const play of all('[data-play]')) {
  play.addEventListener('click', (e) => {
    e.preventDefault()
    if (play.tagName === 'A') history.pushState(null, '', '#training')
    video.scrollIntoView({ block: 'center' })
    video.currentTime = Number(play.dataset.play)
    video.play().catch(() => video.focus({ preventScroll: true }))
    video.focus({ preventScroll: true })
  })
}
video.addEventListener('timeupdate', () => {
  const active = chapters.findLast((b) => Number(b.dataset.play) <= video.currentTime)
  chapters.forEach((b) => {
    if (b === active) b.setAttribute('aria-current', 'true')
    else b.removeAttribute('aria-current')
  })
})

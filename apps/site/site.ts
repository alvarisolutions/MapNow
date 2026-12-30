import { installCosts } from './costs'
import { all, find } from './navigation'
import { heroFilms, installFilm } from './playback'

// Older PDF, training and meeting links remain valid without putting the
// interactive exercise on the commercial landing page.
function routeExample() {
  if (['#example', '#maps', '#training', '#survey-gap'].includes(location.hash)) {
    location.replace('/practice' + location.hash)
  }
}
routeExample()
installCosts(find('#calculator'))
window.addEventListener('hashchange', routeExample)

const cinema = find<HTMLDialogElement>('#screening')
if (typeof cinema.showModal === 'function') {
  const full = find<HTMLAnchorElement>('[data-film="redwood"]')
  const next = find<HTMLAnchorElement>('#screening [data-full]')
  let release: (() => void) | undefined
  let returnFocus: HTMLAnchorElement | undefined

  function show(opener: HTMLAnchorElement) {
    release?.()
    const quick = opener.dataset.film === 'overview'
    const { route: path, base, title, stream } = quick ? heroFilms.overview : heroFilms.redwood
    find('#screening-title').textContent = title
    find<HTMLAnchorElement>('[data-chapters]').href = path
    find<HTMLAnchorElement>('#screening .play-error [download]').href = base + '.mp4'
    find<HTMLAnchorElement>('#screening .play-error a:last-child').href = path + '#transcript'
    next.hidden = !quick
    find('#screening [data-sheets]').hidden = quick
    const video = document.createElement('video')
    video.setAttribute('aria-label', title + ' with English captions')
    video.playsInline = true
    video.preload = 'none'
    video.controls = true
    video.src = base + '.mp4'
    const captions = document.createElement('track')
    captions.kind = 'captions'
    captions.label = 'English (also visible in the film)'
    captions.srclang = 'en'
    captions.src = base + '.vtt'
    video.append(captions)
    find('.screen-rail').append(video)
    if (!cinema.open) {
      returnFocus = opener
      cinema.showModal()
    } else {
      video.focus({ preventScroll: true })
    }
    const film = installFilm(cinema, video, stream)
    release = () => {
      film.stop()
      video.removeAttribute('src')
      video.load()
      video.remove()
    }
    film.play(0)
  }

  for (const link of [...all<HTMLAnchorElement>('[data-film]'), next]) {
    if (link !== next) link.setAttribute('aria-haspopup', 'dialog')
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return
      event.preventDefault()
      show(link === next ? full : link)
    })
  }
  cinema.addEventListener('close', () => {
    if (cinema.open) return
    release?.()
    release = undefined
    returnFocus?.focus({ preventScroll: true })
  })
  cinema.addEventListener('click', (e) => {
    if (e.target !== cinema) return
    const rect = cinema.getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      cinema.close()
  })
  find<HTMLAnchorElement>('#screening a[href="#demo"]').addEventListener('click', () => cinema.close())
  window.addEventListener('pagehide', () => {
    if (cinema.open) cinema.close()
  })
}

const privacy = find<HTMLDialogElement>('#privacy')
all('[data-privacy]').forEach((el) =>
  el.addEventListener('click', (e) => {
    e.preventDefault()
    privacy.showModal()
  }),
)
if (location.hash === '#privacy') privacy.showModal()

const form = find<HTMLFormElement>('#enquiry')
const status = find('.form-status')
const submit = find<HTMLButtonElement>('#enquiry button[type=submit]')
let sending = false
form?.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (sending) return
  const data = Object.fromEntries(new FormData(form))
  if (['name', 'organisation', 'email'].some((key) => !String(data[key]).trim())) {
    status.textContent = 'Please enter your name, organisation and email.'
    status.focus()
    return
  }
  sending = true
  submit.disabled = true
  status.textContent = 'Sending your request…'
  try {
    const response = await fetch('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
    })
    if (response.status === 429) {
      status.textContent = 'Too many requests. Please wait before trying again.'
      return
    }
    if (response.status === 400) {
      status.textContent = 'Check the contact details and try again.'
      return
    }
    if (!response.ok || (await response.json()).received !== true) throw Error('No receipt')
    form.reset()
    form.classList.add('done')
    const title = document.createElement('h3')
    title.textContent = 'Demo requested'
    status.textContent = 'Thanks. We’ve received your MapNow demo request. No automatic email is sent.'
    const link = document.createElement('a')
    link.href = '/watch'
    link.className = 'btn'
    link.textContent = 'Watch the product film'
    form.replaceChildren(title, status, link)
  } catch {
    status.textContent =
      'We couldn’t confirm your request. Your details are still here. Please try again in a moment.'
  } finally {
    sending = false
    submit.disabled = false
    status.focus()
  }
})
// Show the form only once its JSON handler is installed. The recorded demo works without it.
if (form) {
  form.hidden = false
  find('#enquiry-fallback').hidden = true
}

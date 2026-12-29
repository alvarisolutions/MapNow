// Local enhancement only. The document links and notes work without JavaScript.
;(() => {
  'use strict'
  const get = (id) => document.getElementById(id)
  const text = (el, selector) => el.querySelector(selector).textContent.trim()
  const cards = Array.from(document.querySelectorAll('article[data-id]'))
  const byId = new Map(cards.map((c) => [c.dataset.id, c]))
  const topics = Array.from(document.querySelectorAll('button[data-topic]'))
  const controls = ['query', 'project', 'role', 'series', 'mobile-topic'].map(get)
  const [query, project, role, series, topic] = controls
  const sets = new Map([
    ['#five-drafts', 'Five'],
    ['#project-reports', 'Project'],
    ['#peer-comparisons', 'Peer'],
    ['#records', 'Record'],
  ])
  const storageKey = 'mapnow.library.saved.v1'
  const saved = new Set()
  const reader = get('reader')
  const normalize = (s) =>
    s
      .toLocaleLowerCase('en-AU')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  const searchIndex = new Map(
    cards.map((c) => [c, normalize(c.textContent + ' ' + Object.values(c.dataset).join(' '))]),
  )
  let privateStorage = false,
    savedOnly = false,
    visible = cards,
    active = null,
    trigger = null,
    navigated = false
  try {
    const ids = JSON.parse(localStorage.getItem(storageKey) || '[]')
    if (Array.isArray(ids)) for (const id of ids) if (byId.has(id)) saved.add(id)
  } catch {
    privateStorage = true
  }
  const pressed = (el, state) => el.setAttribute('aria-pressed', String(state))
  const pdfLink = (c) => c.querySelector('.pdf-link')
  const title = (c) => text(c, 'h3')
  const dialogLink = (c) => location.origin + location.pathname + '#' + c.dataset.id
  function reflectSave(c) {
    const on = saved.has(c.dataset.id)
    const btn = c.querySelector('.save')
    pressed(btn, on)
    btn.setAttribute('aria-label', (on ? 'Unsave ' : 'Save ') + title(c))
    if (c === active) {
      const button = get('save-open')
      pressed(button, on)
      button.querySelector('span').textContent = on ? 'Saved' : 'Save'
      button.setAttribute('aria-label', on ? 'Unsave example' : 'Save example')
    }
  }
  function filter() {
    const words = normalize(query.value).split(' ')
    const counts = new Map()
    visible = []
    for (const c of cards) {
      const d = c.dataset
      const matches =
        (!project.value || project.value === d.project) &&
        (!role.value || role.value === d.role) &&
        (!series.value || series.value === d.series || (series.value === 'Five' && d.start)) &&
        (!savedOnly || saved.has(d.id)) &&
        words.every((word) => searchIndex.get(c).includes(word))
      if (matches) {
        for (const key of ['', d.topic]) counts.set(key, (counts.get(key) || 0) + 1)
      }
      c.hidden = !matches || Boolean(topic.value && topic.value !== d.topic)
      if (!c.hidden) visible.push(c)
    }
    for (const btn of topics) {
      const key = btn.dataset.topic
      pressed(btn, key === topic.value)
      btn.querySelector('.count').textContent = counts.get(key) || 0
    }
    get('save-count').textContent = saved.size
    pressed(get('saved'), savedOnly)
    get('results').textContent =
      visible.length + (savedOnly ? ' saved' : '') + (visible.length === 1 ? ' example' : ' examples')
    get('reset').hidden = !savedOnly && controls.every((c) => !c.value)
    get('five').hidden = !get('reset').hidden
    if (!active && !byId.has(location.hash.slice(1)) && (sets.has(location.hash) || series.value)) {
      const anchor = [...sets].find(([, group]) => group === series.value)?.[0] || ''
      if (location.hash !== anchor)
        history.replaceState(null, '', location.pathname + location.search + anchor)
    }
    get('download').disabled = !visible.length
    get('empty').hidden = visible.length > 0
    get('empty-text').textContent =
      savedOnly && !saved.size
        ? 'Select a bookmark on any card to save it here.'
        : 'Try a different place, topic or permit.'
    get('saved-note').hidden = !savedOnly && !privateStorage
    get('saved-note').textContent = privateStorage
      ? 'Browser storage is unavailable. Export the list before leaving this page.'
      : 'Bookmarks stay in this browser. Export a CSV to take your selection with you.'
  }
  function toggle(c) {
    const id = c.dataset.id
    if (saved.has(id)) saved.delete(id)
    else saved.add(id)
    try {
      localStorage.setItem(storageKey, JSON.stringify([...saved]))
    } catch {
      privateStorage = true
    }
    reflectSave(c)
    filter()
    if (!reader.open && c.hidden) get('examples').focus()
  }
  function reset() {
    controls.forEach((el) => {
      el.value = ''
    })
    savedOnly = false
  }
  function returnToResults() {
    filter()
    get('examples').focus({ preventScroll: true })
    get('examples').scrollIntoView({ block: 'start' })
  }
  let noticeTimer
  const message = (m) => {
    clearTimeout(noticeTimer)
    get('notice').textContent = m
    if (m)
      noticeTimer = setTimeout(() => {
        get('notice').textContent = ''
      }, 3200)
  }
  const compact = matchMedia('(max-width: 760px)')
  let preferNotes = false
  function expandMap(large) {
    reader.classList.toggle('full-map', large)
    get('panel').hidden = large
    get('map-title').hidden = !large
    get('map-lesson').hidden = !large
    get('pdf-tip').hidden = large
    reader.setAttribute('aria-labelledby', large ? 'map-title' : 'reader-title')
    get('expand').setAttribute('aria-expanded', String(!large))
    get('expand').querySelector('span').textContent = large ? 'Show notes' : 'Expand map'
  }
  get('expand').onclick = () => {
    preferNotes = get('panel').hidden
    expandMap(!preferNotes)
  }
  compact.addEventListener('change', () => expandMap(false))
  function focusHeading() {
    get(reader.getAttribute('aria-labelledby')).focus({ preventScroll: true })
  }
  // Supply the actual slot dimensions to native PDF viewers before navigation.
  // The CSS box follows the reader when the window or notes panel changes.
  const slot = get('frame')
  function fit(frame) {
    frame.width = String(slot.clientWidth)
    frame.height = String(slot.clientHeight)
  }
  const resize = new ResizeObserver(() => {
    const frame = slot.querySelector('iframe')
    if (frame) fit(frame)
  })
  resize.observe(slot)
  function unload() {
    expandMap(false)
    get('expand').hidden = true
    get('frame').querySelector('iframe')?.remove()
    get('load-box').hidden = false
  }
  function loadPDF() {
    if (!active || active.dataset.viewer !== 'pdf') return
    unload()
    const frame = document.createElement('iframe')
    frame.referrerPolicy = 'no-referrer'
    frame.title = title(active) + ' · original PDF page ' + active.dataset.page
    get('expand').hidden = false
    get('load-box').hidden = true
    // Some native viewers centre the sheet against the browser, even inside
    // a narrower frame. Open at full width and keep the user's choice while browsing.
    expandMap(!compact.matches && !preferNotes)
    fit(frame)
    frame.src = pdfLink(active).href + '&view=Fit'
    slot.append(frame)
  }
  function updatePosition() {
    const index = visible.indexOf(active)
    get('position').textContent = index >= 0 ? index + 1 + ' / ' + visible.length : 'Linked map'
    get('prev').disabled = index <= 0
    get('next').disabled = index < 0 || index === visible.length - 1
  }
  function render(card, fromClick = false) {
    unload()
    active = card
    message('')
    const d = card.dataset
    const linked = pdfLink(card)
    get('reader-place').textContent = d.project
    get('reader-title').textContent = title(card)
    get('map-title').textContent = d.project + ' · ' + title(card)
    get('map-lesson').querySelector('span').textContent = card.querySelector('.lesson').textContent
    get('page-hint').textContent =
      'PDF page ' + d.page + ' · ' + linked.textContent.replace('PDF · ', '').trim()
    get('direct').href = linked.href
    get('notes').replaceChildren(card.querySelector('.inside').cloneNode(true))
    const related = cards.filter((c) => c !== active && c.dataset.project === d.project)
    const links = get('related-links')
    links.parentElement.hidden = !related.length
    links.replaceChildren()
    for (const sibling of related) {
      const btn = document.createElement('button')
      btn.textContent = title(sibling) + ' · p. ' + sibling.dataset.page
      btn.addEventListener('click', () => move(sibling, true))
      links.append(btn)
    }
    const external = d.viewer === 'external'
    const canView = window.navigator.pdfViewerEnabled !== false && !compact.matches
    get('load-title').textContent = external ? 'Open the council document' : 'View the original map'
    get('load-text').textContent =
      (external
        ? 'The council only allows a separate viewer. Use Open PDF above.'
        : 'Load the original from its publisher or open it in a new tab.') +
      ' Go to PDF page ' +
      d.page +
      '.'
    get('load').hidden = external
    if (!reader.open) reader.showModal()
    reader.querySelector('.reader-sheet').scrollTop = 0
    reader.querySelector('.reader-notes').scrollTop = 0
    if (fromClick && canView && !external) loadPDF()
    reflectSave(card)
    updatePosition()
  }
  function move(card, focusTitle = false) {
    if (!card) return
    const first = !reader.open
    if (first) {
      trigger = document.activeElement
      navigated = true
      history.pushState({ mapReader: true }, '', dialogLink(card))
    } else history.replaceState(history.state, '', dialogLink(card))
    render(card, true)
    if (first || focusTitle) focusHeading()
  }
  function restore() {
    const card = byId.get(location.hash.slice(1))
    if (card) {
      const first = !reader.open
      navigated = Boolean(history.state?.mapReader)
      render(card)
      if (first) focusHeading()
    } else {
      if (reader.open) reader.close()
      if (sets.has(location.hash) && series.value !== sets.get(location.hash)) {
        reset()
        series.value = sets.get(location.hash)
        filter()
      }
    }
  }
  function dismiss() {
    if (navigated) history.back()
    else {
      history.replaceState(null, '', location.pathname + location.search)
      reader.close()
    }
  }
  reader.addEventListener('cancel', (event) => {
    event.preventDefault()
    dismiss()
  })
  reader.addEventListener('close', () => {
    unload()
    preferNotes = false
    active = null
    const target =
      trigger && trigger !== document.body && !trigger.closest('[hidden]') ? trigger : get('examples')
    target.focus({ preventScroll: true })
    trigger = null
    navigated = false
  })
  reader.addEventListener('click', (e) => {
    if (e.target === reader) dismiss()
  })
  window.addEventListener('hashchange', restore)
  get('close').onclick = dismiss
  get('prev').onclick = () => move(visible[visible.indexOf(active) - 1])
  get('next').onclick = () => move(visible[visible.indexOf(active) + 1])
  get('load').onclick = () => {
    loadPDF()
    focusHeading()
  }
  get('save-open').onclick = () => {
    toggle(active)
    updatePosition()
    message(
      (saved.has(active.dataset.id) ? 'Saved' : 'Removed from saved maps') +
        (privateStorage ? ' · This tab only' : ''),
    )
  }
  get('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(dialogLink(active))
      message('Link copied')
    } catch {
      message('Copy the link from your address bar.')
    }
  }
  for (const card of cards) {
    reflectSave(card)
    card.querySelector('.save').onclick = () => toggle(card)
    const link = card.querySelector('.open')
    link.setAttribute('aria-haspopup', 'dialog')
    link.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return
      e.preventDefault()
      move(card)
    })
  }
  controls.forEach((el) => el.addEventListener('input', filter))
  topics.forEach((btn) =>
    btn.addEventListener('click', () => {
      topic.value = btn.dataset.topic
      filter()
      if (get('examples').getBoundingClientRect().top < 0) get('examples').scrollIntoView()
    }),
  )
  get('reset').onclick = get('all').onclick = () => {
    reset()
    returnToResults()
  }
  get('saved').onclick = () => {
    const next = !savedOnly
    reset()
    savedOnly = next
    filter()
    get('examples').focus({ preventScroll: true })
  }
  get('five').onclick = () => {
    reset()
    series.value = 'Five'
    returnToResults()
  }
  get('journey').onclick = () => {
    reset()
    project.value = byId.get('kennedy-28').dataset.project
    returnToResults()
  }
  get('download').onclick = () => {
    const rows = [
      [
        'Project',
        'Map',
        'Review path',
        'Topic',
        'Document',
        'Publisher and date',
        'Reference',
        'PDF page',
        'Original PDF',
        'Observed',
        'What to carry forward',
        'Library link',
      ],
    ]
    for (const c of visible) {
      const paragraphs = c.querySelectorAll('.inside > p')
      rows.push([
        c.dataset.project,
        title(c),
        text(c, '.role'),
        c.dataset.topic,
        text(c, '.doc-title'),
        text(c, '.meta p:nth-of-type(2)'),
        text(c, '.meta p:nth-of-type(3)'),
        c.dataset.page,
        pdfLink(c).href,
        paragraphs[0].textContent,
        paragraphs[1].textContent,
        dialogLink(c),
      ])
    }
    const quote = (s) => '"' + s.replace(/^([=+@-])/, "'$1").replaceAll('"', '""') + '"'
    const csv = rows.map((row) => row.map(quote).join(',')).join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' }))
    a.download = 'MapNow-map-references.csv'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 2500)
  }
  document.documentElement.classList.add('enhanced')
  if (sets.has(location.hash)) series.value = sets.get(location.hash)
  filter()
  restore()
})()

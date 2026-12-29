// This screen uses fixed case codes and local files. No participant identity fields,
// network requests, browser persistence or result defaults.
'use strict'
const byId = (id) => document.getElementById(id)
const cases = ['01', '02', '03', '04', '05']
const consultants = ['P01', 'P02']
const outcomes = [
  ['', 'Choose'],
  ['ready', 'Ready'],
  ['timeout', 'Timeout'],
  ['failed', 'Failed'],
  ['incomplete', 'Incomplete'],
]
const autonomy = [
  ['', 'Choose'],
  ['solo', 'Unaided'],
  ['help', 'Helped'],
  ['miss', 'Did not finish'],
]
const make = (type, text, cls) => {
  const node = document.createElement(type)
  if (cls) node.className = cls
  if (text !== undefined) node.textContent = text
  return node
}
function field(id, caption, choices, seconds = false) {
  const container = make('label')
  const label = make('span', caption, 'lab')
  const control = make(choices ? 'select' : 'input')
  control.id = id
  control.autocomplete = 'off'
  if (choices) {
    for (const [value, text] of choices) control.add(new Option(text, value))
  } else {
    Object.assign(control, {
      type: 'number',
      min: '0.01',
      max: '99999999',
      step: '0.01',
      inputMode: 'decimal',
    })
    if (seconds) control.placeholder = 'Sec'
  }
  container.append(label, control)
  return container
}
for (const id of cases) {
  const row = make('div', undefined, 'group')
  row.setAttribute('role', 'group')
  row.setAttribute('aria-label', 'Case ' + id)
  row.append(
    make('strong', id),
    field('old' + id, 'Previous minutes'),
    field('new' + id, 'MapNow minutes'),
  )
  for (const [key, caption] of [
    ['initial', 'First set'],
    ['revision', 'Revision'],
  ]) {
    const pair = make('div', undefined, 'pair')
    pair.append(field(key + id, caption, outcomes), field(key + 'Time' + id, 'Seconds', null, true))
    row.append(pair)
  }
  byId('times').append(row)
}
for (const code of consultants) {
  const row = make('div', undefined, 'person')
  row.setAttribute('role', 'group')
  row.setAttribute('aria-label', 'Consultant ' + code)
  row.append(
    make('strong', code),
    field('routine' + code, 'Routine draft', autonomy),
    field('refer' + code, 'Referral', autonomy),
  )
  byId('people').append(row)
}
const fields = [...document.querySelectorAll('input:not([type=file]),select')]
const keys = fields.map((e) => e.id)
function read() {
  return Object.fromEntries(
    fields.map((e) => [
      e.id,
      e.type === 'checkbox'
        ? e.checked
        : e.type === 'number'
          ? e.value === ''
            ? null
            : e.valueAsNumber
          : e.value,
    ]),
  )
}
const version = 'MapNow-paired-v1'
function validate(data) {
  if (
    !data ||
    Array.isArray(data) ||
    typeof data !== 'object' ||
    Object.keys(data).length !== keys.length
  )
    return false
  for (const el of fields) {
    const val = data[el.id]
    if (el.type === 'checkbox') {
      if (typeof val !== 'boolean') return false
    } else if (el.type === 'number') {
      if (val === null) continue
      const scale = Number(el.step) === 1 ? 1 : 100
      if (
        typeof val !== 'number' ||
        !Number.isFinite(val) ||
        val < Number(el.min) ||
        val > Number(el.max) ||
        Math.round(val * scale) / scale !== val
      )
        return false
    } else if (![...el.options].some((o) => o.value === val)) return false
  }
  for (const id of cases)
    for (const key of ['initial', 'revision']) {
      if (data[key + id] !== 'ready' && data[key + 'Time' + id] !== null) return false
    }
  return data.planted === null || data.caught === null || data.planted >= data.caught
}
function apply(values) {
  for (const el of fields) {
    if (el.type === 'checkbox') el.checked = values?.[el.id] ?? false
    else el.value = values?.[el.id] ?? ''
  }
  refresh()
}
const median = (values) => values.slice().sort((a, b) => a - b)[2]
const describe = (id) =>
  byId(id).selectedOptions[0]?.value ? byId(id).selectedOptions[0].text : 'Pending'
const format = (value) => (value === null ? 'Pending' : String(value))
function renderTable(s) {
  const table = make('table', undefined, 'score-table')
  const head = table.createTHead().insertRow()
  for (const title of ['Case', 'Previous (min)', 'MapNow (min)', 'First set', 'Revision'])
    head.append(make('th', title))
  const body = table.createTBody()
  for (const id of cases) {
    const row = body.insertRow()
    const clock = (key) =>
      s[key + id] === 'ready'
        ? s[key + 'Time' + id] === null
          ? 'Ready, time missing'
          : s[key + 'Time' + id] + ' s'
        : describe(key + id)
    for (const value of [
      id,
      format(s['old' + id]),
      format(s['new' + id]),
      clock('initial'),
      clock('revision'),
    ])
      row.insertCell().textContent = value
  }
  byId('table').replaceChildren(table)
  byId('scope').textContent = s.confirmed
    ? 'Facilitator confirmed five authorised primary pairs.'
    : 'Unconfirmed inputs. No performance claims.'
  byId('quality').textContent = [
    format(s.planted) + ' planted',
    format(s.caught) + ' caught',
    format(s.accepted) + ' accepted errors',
    s.review ? 'review complete' : 'review pending',
  ].join(' · ')
  byId('autonomy').textContent = consultants
    .map(
      (code) =>
        code + ' routine ' + describe('routine' + code) + ', referral ' + describe('refer' + code),
    )
    .join('    /    ')
}
function refresh() {
  for (const id of cases)
    for (const key of ['initial', 'revision']) {
      const input = byId(key + 'Time' + id)
      input.disabled = byId(key + id).value !== 'ready'
      if (input.disabled) input.value = ''
    }
  const s = read()
  const invalid = fields.some((el) => !el.validity.valid) || !validate(s)
  const targets = byId('results')
  const results = document.createDocumentFragment()
  function display(title, value, caption, state = 'pending') {
    const item = make('article', undefined, 'result')
    item.dataset.state = state
    item.append(make('small', title), make('strong', value), make('p', caption))
    results.append(item)
  }
  const labels = [
    'M01 · Elapsed',
    'M02 · First set',
    'M03 · Revision',
    'M04 · Quality',
    'M05 · Autonomy',
  ]
  const goals = [
    '50% lower median',
    '4 of 5 in 10 minutes',
    '4 of 5 in 2 minutes',
    'Catch all, accept none',
    'Both work unaided',
  ]
  byId('notice').textContent = invalid
    ? 'Check positive times with up to two decimal places and whole fault counts. Caught cannot exceed planted.'
    : ''
  byId('save').disabled = invalid
  byId('print').disabled = invalid
  if (!s.confirmed || invalid) {
    labels.forEach((title, i) =>
      display(title, invalid ? 'Check fields' : s.confirmed ? 'Pending' : 'Awaiting study', goals[i]),
    )
  } else {
    const valid = cases.filter((id) => s['old' + id] !== null && s['new' + id] !== null)
    if (valid.length === 5) {
      const historical = median(cases.map((id) => s['old' + id]))
      const current = median(cases.map((id) => s['new' + id]))
      const difference = ((historical - current) / historical) * 100
      const percent = Math.abs(difference)
      const label =
        difference === 0
          ? 'Equal'
          : (percent < 0.01
              ? '<0.01'
              : (Math.floor(percent * 100 + 1e-9) / 100).toLocaleString('en-AU', {
                  maximumFractionDigits: 2,
                })) +
            '% ' +
            (difference > 0 ? 'lower' : 'higher')
      display(
        labels[0],
        label,
        (current * 2 <= historical ? 'Met' : 'Missed') + ' · ' + historical + ' to ' + current + ' min',
        current * 2 <= historical ? 'met' : 'miss',
      )
    } else display(labels[0], valid.length + ' / 5 pairs', 'All five pairs required.')
    for (const [key, i, limit] of [
      ['initial', 1, 600],
      ['revision', 2, 120],
    ]) {
      const waiting = cases.filter(
        (id) => !s[key + id] || (s[key + id] === 'ready' && s[key + 'Time' + id] === null),
      ).length
      const hits = cases.filter(
        (id) =>
          s[key + id] === 'ready' && s[key + 'Time' + id] !== null && s[key + 'Time' + id] <= limit,
      ).length
      const state = waiting ? 'pending' : hits >= 4 ? 'met' : 'miss'
      display(
        labels[i],
        hits + ' / 5 on time',
        waiting
          ? waiting + ' pending · ' + (5 - waiting - hits) + ' missed'
          : (hits >= 4 ? 'Met' : 'Missed') + ' · ' + (5 - hits) + ' late or incomplete',
        state,
      )
    }
    if (s.accepted > 0)
      display(
        labels[3],
        'Missed',
        s.accepted + ' accepted critical ' + (s.accepted === 1 ? 'error.' : 'errors.'),
        'miss',
      )
    else if (!s.review || !s.planted || s.caught === null || s.accepted === null)
      display(labels[3], 'Pending', 'Review all cases and plant critical faults.')
    else
      display(
        labels[3],
        s.caught === s.planted ? 'Met' : 'Missed',
        s.caught + ' of ' + s.planted + ' caught · 0 accepted',
        s.caught === s.planted ? 'met' : 'miss',
      )
    const values = consultants.flatMap((code) => [s['routine' + code], s['refer' + code]])
    if (values.some((v) => v === 'help' || v === 'miss'))
      display(labels[4], 'Missed', 'Help or incomplete work recorded.', 'miss')
    else if (values.every((v) => v === 'solo'))
      display(labels[4], 'Met', 'Both completed both tasks unaided.', 'met')
    else display(labels[4], 'Pending', 'Observe both tasks for both people.')
  }
  targets.replaceChildren(results)
  renderTable(s)
}
let unsaved = false
for (const field of fields)
  field.addEventListener('input', () => {
    unsaved = true
    refresh()
  })
const abandon = () => !unsaved || confirm('Discard the unsaved scores on this page?')
byId('save').onclick = () => {
  const payload = read()
  if (!validate(payload)) return
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ version, payload }, null, 2)], { type: 'application/json' }),
  )
  const link = make('a')
  link.href = url
  link.download =
    'MapNow-private-results-' + new Date().toISOString().slice(0, 19).replaceAll(':', '-') + 'Z.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  unsaved = false
  byId('notice').textContent = 'Check your downloads and keep the results with your controlled evidence.'
}
byId('open').onclick = () => byId('upload').click()
byId('upload').onchange = async (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    if (file.size > 16384) throw Error()
    const input = JSON.parse(await file.text())
    if (input.version !== version || Object.keys(input).length !== 2 || !validate(input.payload))
      throw Error()
    if (!abandon()) return
    apply(input.payload)
    unsaved = false
    byId('notice').textContent =
      'Private results opened. Check the five primary attempts before reporting.'
  } catch {
    byId('notice').textContent =
      'Choose a valid MapNow results file. Your current entries are unchanged.'
  }
}
byId('reset').onclick = () => {
  if (!confirm('Clear all scores in this window? Downloaded files will be kept.')) return
  apply(null)
  unsaved = false
}
byId('print').onclick = () => {
  refresh()
  if (!byId('print').disabled) window.print()
}
window.addEventListener('beforeunload', (e) => {
  if (unsaved) {
    e.preventDefault()
    e.returnValue = true
  }
})
window.addEventListener('beforeprint', refresh)
apply(null)

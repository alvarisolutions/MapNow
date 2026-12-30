import { estimate, example, fields, limits, type Field } from './estimate'

const money = (n: number) =>
  n.toLocaleString('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
const count = (n: number) => n.toLocaleString('en-AU', { maximumFractionDigits: 1 })
const labels: Record<Field, string> = {
  reports: 'Reports per month',
  maps: 'Maps per report',
  share: 'Routine share (%)',
  fee: 'Avoidable fee per map ($)',
  minutes: 'Internal minutes per map',
  hourly: 'Staff cost per hour ($)',
  software: 'Software per month ($)',
  setup: 'One-off setup ($)',
}
export function installCosts(section: HTMLElement) {
  const node = (key: string) => section.querySelector<HTMLElement>('[data-value="' + key + '"]')!
  const field = (key: Field) => section.querySelector<HTMLInputElement>('#cost-' + key)!
  const detail = section.querySelector<HTMLDetailsElement>('details')!
  const print = section.querySelector<HTMLButtonElement>('[data-print]')!
  for (const key of fields) {
    const el = field(key)
    el.max = String(limits[key])
    el.addEventListener('input', update)
  }
  function update() {
    const settings = { ...example }
    for (const key of fields) {
      const input = field(key)
      settings[key] = input.validity.badInput
        ? NaN
        : input.value.trim() === ''
          ? null
          : input.valueAsNumber
    }
    const r = estimate(settings)
    for (const key of fields) field(key).setAttribute('aria-invalid', String(r.invalid.includes(key)))
    const first = r.invalid[0]
    node('error').textContent = first
      ? labels[first] +
        ' needs a ' +
        (['reports', 'maps'].includes(first) ? 'whole ' : '') +
        'number from 0 to ' +
        count(limits[first]) +
        (['reports', 'maps'].includes(first) ? '.' : ', with up to two decimal places.')
      : ''
    const invalid = !!first
    print.disabled = invalid
    node('gross').textContent = r.gross == null ? '—' : money(r.gross)
    node('routine').textContent =
      r.routine == null
        ? 'Check the figures to update your estimate.'
        : count(r.routine) + ' of ' + count(r.total!) + ' maps per year could move in-house.'
    const result = 'details' in r ? r.details : undefined
    node('costs').hidden = !result
    node('incomplete').hidden = !!result || invalid
    node('method').textContent =
      r.routine == null
        ? ''
        : count(settings.reports!) +
          ' reports × 12 months × ' +
          count(settings.maps!) +
          ' maps × ' +
          settings.share +
          '% ≈ ' +
          count(r.routine) +
          ' routine maps. At ' +
          money(settings.fee!) +
          ' each, that’s ' +
          money(r.gross!) +
          ' before costs.'
    if (result) {
      node('labour').textContent = money(result.labour) + ' for ' + count(result.hours) + ' h'
      node('fixed').textContent = money(result.fixed)
      node('net').textContent = money(Math.abs(result.net))
      node('netLabel').textContent =
        result.net < 0
          ? 'Additional first-year cost'
          : result.net === 0
            ? 'First-year difference'
            : 'Potential first-year saving'
      node('breakeven').textContent =
        result.breakEven == null
          ? result.contribution === 0
            ? 'Internal work uses the whole fee per map. No margin remains for fixed costs.'
            : 'Internal work costs more per map than the fee avoided. More volume increases the cost.'
          : result.breakEven === 0
            ? 'No fixed costs entered. Each routine map contributes ' + money(result.contribution) + '.'
            : 'Break-even at ' +
              count(result.breakEven) +
              ' routine ' +
              (result.breakEven === 1 ? 'map' : 'maps') +
              ' in year one.'
    }
    const screen = invalid
      ? 'Check your assumptions.'
      : node('routine').textContent +
        ' ' +
        node('gross').textContent +
        ' in fees before costs.' +
        (result ? ' ' + node('netLabel').textContent + ' ' + node('net').textContent + '.' : '')
    node('spoken').textContent = screen
    node('summary').textContent = fields
      .filter((k) => settings[k] != null)
      .map((key) => labels[key] + '  ' + field(key).value)
      .join('   ·   ')
  }
  section.querySelector('[data-reset]')!.addEventListener('click', () => {
    for (const key of fields) field(key).value = example[key] == null ? '' : String(example[key])
    detail.open = false
    update()
    node('spoken').textContent = 'Illustrative values restored. ' + node('spoken').textContent
    field('reports').focus()
  })
  print.addEventListener('click', () => {
    document.body.classList.add('printing-costs')
    try {
      window.print()
    } finally {
      document.body.classList.remove('printing-costs')
    }
  })
  update()
  section.hidden = false
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { estimate, example } from '../apps/site/estimate'
test('Savings tool separates illustrative fees from a complete first-year estimate', () => {
  const basic = estimate(example)
  assert.deepEqual(basic, { invalid: [], total: 720, routine: 432, gross: 64800 })
  const paid = { ...example, minutes: 30, hourly: 100, software: 500, setup: 2400 }
  const full = estimate(paid)
  assert.deepEqual('details' in full && full.details, {
    hours: 216,
    labour: 21600,
    fixed: 8400,
    net: 34800,
    breakEven: 84,
    contribution: 100,
  })
  for (const input of [
    { ...paid, minutes: null },
    { ...paid, software: null },
    { ...paid, hourly: null },
    { ...paid, setup: null },
  ])
    assert.ok(!('details' in estimate(input)))
  for (const [input, net, breakEven] of [
    [{ ...paid, minutes: 90 }, -8400, null],
    [{ ...paid, share: 0 }, -8400, 84],
    [{ ...paid, reports: 0 }, -8400, 84],
    [{ ...paid, fee: 0 }, -30000, null],
    [{ ...paid, setup: 0, software: 0 }, 43200, 0],
    [{ ...paid, software: 3600, setup: 0 }, 0, 432],
    [{ ...paid, software: 3600, setup: 0.01 }, -0.01, 433],
  ] as const) {
    const r = estimate(input)
    assert.ok('details' in r && r.details)
    assert.equal(r.details.net, net)
    assert.equal(r.details.breakEven, breakEven)
  }
})
test('Cleared, fractional, unlimited and out-of-range inputs do not produce a false saving', () => {
  for (const input of [
    { reports: null },
    { reports: 0.5 },
    { share: -1 },
    { share: 100.1 },
    { fee: NaN },
    { maps: Infinity },
    { hourly: -1 },
    { software: 1e12 },
    { fee: 0.001 },
  ]) {
    const result = estimate({ ...example, ...input })
    assert.equal(result.invalid.length, 1)
    assert.ok(!('gross' in result))
  }
})

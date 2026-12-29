// Help a contended Windows host start the embedded spatial runtime. This does
// not change scenario assertions, clocks or measured trial targets.
export const testTime = (ms: number) =>
  ms * Math.min(30, Math.max(1, Number(process.env.MAPNOW_TEST_SCALE) || 1))

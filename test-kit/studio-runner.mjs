// Browser-safe runner. Load only the reviewed scenarios.json bundled with the build.
// The adapter must create a fresh synthetic scope and enforce it on the server.
const actions = new Set([
  'prepare', 'interpret', 'generate', 'export', 'revise', 'checkReport', 'refer',
  'validate', 'confirmTestBoundary', 'mockProvider', 'search', 'chooseParcel',
  'draw', 'import', 'register', 'editTitle', 'manual'
]);
const blocked = new Set(['__proto__', 'constructor', 'prototype']);
const valid = (ok, message) => { if (!ok) throw new Error(message); };
export function validateScenario(s) {
  valid(s && /^S\d{2}$/.test(s.id) && /^[A-Z]{2}\d{2}$/.test(s.caseId), 'Invalid scenario identity');
  valid(Array.isArray(s.steps) && s.steps.length > 0 && s.steps.length <= 30, 'Invalid step count');
  for (const step of s.steps) {
    valid(actions.has(step.action) && typeof step.instruction === 'string', 'Invalid action');
    valid(step.input && typeof step.input === 'object' && !Array.isArray(step.input), 'Invalid input');
    if (step.input.file != null) {
      const [dir,name,...tail] = String(step.input.file).split('/');
      valid(dir === s.caseId && !tail.length && /^[a-z0-9_-]+\.[a-z0-9]+$/i.test(name), 'Invalid fixture file');
    }
    valid(Array.isArray(step.checks) && step.checks.length > 0, 'Checks missing');
    for (const c of step.checks) {
      valid(Object.hasOwn(c,'value') && typeof c.path === 'string' &&
        c.path.split('.').every(k => /^[a-z][A-Za-z0-9]*$/.test(k) && !blocked.has(k)), 'Invalid check');
    }
  }
}
function read(obj, path) {
  for (const key of path.split('.')) {
    if (obj == null || !Object.hasOwn(obj, key)) return undefined;
    obj = obj[key];
  }
  return obj;
}
export function compareChecks(checks, observed) {
  return checks.map(({path,value}) => {
    const actual = read(observed,path);
    const pass = typeof value === 'number' && path.endsWith('M2')
      ? Number.isFinite(actual) && Math.abs(actual - value) <= 0.01
      : JSON.stringify(actual) === JSON.stringify(value);
    return {path, expected:value, actual:actual === undefined ? '[missing]' : actual, pass};
  });
}
export async function runScenario(scenario, adapter, options = {}) {
  const s = structuredClone(scenario);
  validateScenario(s);
  const {onEvent = () => {}, beforeStep = async () => {}, signal} = options;
  const result = {id:s.id, caseId:s.caseId, status:'running', steps:[]};
  const start = performance.now();
  let scope;
  let i = 0;
  try {
    signal?.throwIfAborted();
    scope = await adapter.begin({caseId:s.caseId, scenarioId:s.id, signal});
    valid(scope?.kind === 'synthetic' && scope?.runId && scope?.projectId, 'Synthetic scope required');
    const identity = {projectId:scope.projectId, runId:scope.runId};
    result.runId = scope.runId;
    for (const step of s.steps) {
      i++;
      signal?.throwIfAborted();
      const event = {index:i, action:step.action, instruction:step.instruction};
      await beforeStep({...event, ...identity});
      signal?.throwIfAborted();
      const t = performance.now();
      // Never supply expected results to the application command.
      const response = await adapter.perform({...identity, stepIndex:i, action:step.action,
        input:structuredClone(step.input), signal});
      signal?.throwIfAborted();
      valid(response?.kind === 'synthetic' && response.projectId === identity.projectId &&
        response.runId === identity.runId, 'Unexpected result scope');
      const checks = compareChecks(step.checks, response.observed);
      const saved = {...event, durationMs:Math.round(performance.now()-t), checks,
        passed:checks.every(c=>c.pass), evidenceId:response.evidenceId ?? null};
      result.steps.push(saved);
      await onEvent(structuredClone(saved));
      if (!saved.passed) { result.status='failed'; break; }
    }
    if (result.status === 'running') result.status='passed';
  } catch (err) {
    result.status = signal?.aborted ? 'cancelled' : 'error';
    result.failedStep = i;
    result.error = ['DEPENDENCY_UNAVAILABLE','NOT_IMPLEMENTED','AUTH_REQUIRED','INPUT_INVALID','TIMEOUT']
      .includes(err?.code) ? err.code : 'SCENARIO_ERROR';
    if (result.error === 'DEPENDENCY_UNAVAILABLE' || result.error === 'NOT_IMPLEMENTED') result.status='blocked';
  } finally {
    result.durationMs = Math.round(performance.now()-start);
    if (scope?.kind === 'synthetic' && scope.runId && scope.projectId && adapter.finish) {
      try { await adapter.finish({projectId:scope.projectId,runId:scope.runId,status:result.status}); }
      catch { result.status='error'; result.error='FINISH_FAILED'; }
    }
  }
  return result;
}

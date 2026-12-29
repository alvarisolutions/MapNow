import test from 'node:test'
import { verifyLaunch } from './pilot-access'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { init, close, query, execute } from '../apps/worker/db'
import { processOne } from '../apps/worker/queue'
import { runScenario } from '../test-kit/studio-runner.mjs'
import scenarios from '../test-kit/scenarios.json'
import { localAdapter } from '../packages/scenarios/local.mjs'
test('RPC commands, scoped access, ordered queue and server evidence', async () => {
  assert.ok(!process.env.MAPNOW_DATABASE_URL, 'Embedded tests only')
  await init()
  try {
    await execute(`create schema auth; create schema storage;create role authenticated;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.actor')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean);`)
    await execute(readFileSync('supabase/migrations/20261225211411_mapnow.sql', 'utf8'))
    const user = randomUUID(),
      other = randomUUID(),
      org = randomUUID(),
      org2 = randomUUID()
    await execute(`insert into auth.users values('${user}'),('${other}');
 insert into app.organisations values('${org}','Test'),('${org2}','Other');
 insert into private.members(org_id,actor,test_operator) values('${org}','${user}',true),('${org2}','${other}',true);`)
    async function rpc(name: string, payload: any, actor = user) {
      assert.match(name, /^(begin_scenario|start_scenario_step|get_test_step|finish_scenario)$/)
      await execute(`set test.actor='${actor}'; set role authenticated;`)
      try {
        return (await query('select api.' + name + '($1::jsonb) as response', [JSON.stringify(payload)]))
          .response
      } finally {
        await execute('reset role;')
      }
    }
    await verifyLaunch(user, other, org, org2)
    const req = { requestId: randomUUID(), version: 1, scenarioId: 'S03', caseId: 'MN00' }
    const scope = await rpc('begin_scenario', req)
    assert.deepEqual(await rpc('begin_scenario', req), scope)
    const step = { ...scope, stepIndex: 1 }
    await assert.rejects(rpc('start_scenario_step', step, other))
    await assert.rejects(rpc('start_scenario_step', { ...step, kind: 'live' }))
    await assert.rejects(rpc('start_scenario_step', { ...step, projectId: randomUUID() }))
    await assert.rejects(rpc('start_scenario_step', { ...step, stepIndex: 2 }))
    assert.equal((await rpc('start_scenario_step', step)).state, 'queued')
    assert.equal((await rpc('start_scenario_step', step)).state, 'queued')
    await execute(`update private.members set active=false where actor='${user}'`)
    await assert.rejects(rpc('get_test_step', step))
    assert.equal(await processOne(), false)
    await execute(`update private.members set active=true where actor='${user}'`)
    assert.equal((await rpc('finish_scenario', { ...scope, clientStatus: 'passed' })).status, 'failed')
    const adapter = localAdapter(async (name: string, payload: any) => {
      const res = await rpc(name, payload)
      if (name === 'start_scenario_step') {
        await processOne()
        return rpc('get_test_step', payload)
      }
      return res
    })
    const suite = process.env.MAPNOW_ALL_SQL === '1' ? scenarios : [scenarios[2]]
    for (const s of suite) {
      const result: any = await runScenario(s, adapter)
      console.log('SQL RPC', s.id, result.status, result.steps.length, result.durationMs)
      assert.equal(result.status, 'passed', JSON.stringify(result))
    }
  } finally {
    await close()
  }
})

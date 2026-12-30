import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { execute, query } from '../apps/worker/db'
import { exercisePilot } from './pilot-workflow'

const pilotKey = 'a'.repeat(64)
const formKey = 'b'.repeat(64)
const digest = (s: string) => createHash('sha256').update(s).digest('hex')

export async function installLaunch(user: string, other: string, org: string, org2: string) {
  const session = randomUUID(),
    alternate = randomUUID()
  await execute(`create role anon;
    create function auth.jwt() returns jsonb language sql stable as $$select current_setting('test.jwt')::jsonb$$;
    create table auth.sessions(id uuid primary key, user_id uuid not null);
    insert into auth.sessions values('${session}','${user}'),('${alternate}','${other}')`)
  for (const f of [
    '20261227132047_pilot_access',
    '20261227132132_demo_enquiries',
    '20261227143714_operator_access',
    '20261229140345_wattlebend_pilot',
  ]) {
    await execute(readFileSync('supabase/migrations/' + f + '.sql', 'utf8'))
  }
  await execute(`insert into private.launch_keys values
    ('pilot',decode('${digest(pilotKey)}','hex'),true),
    ('enquiries',decode('${digest(formKey)}','hex'),true);
    insert into private.pilot_access values('${user}','${org}',now()+interval '1 day'),
      ('${other}','${org2}',now()+interval '1 day');`)
  async function request(
    sql: string,
    args: unknown[],
    actor = user,
    key = pilotKey,
    aal = 'aal2',
    role = 'authenticated',
  ) {
    const claims = { aal, session_id: actor === user ? session : alternate, is_anonymous: false }
    await execute(`set test.actor='${actor}';set test.jwt='${JSON.stringify(claims)}';
      set request.headers='${JSON.stringify({ 'x-mapnow-gate': key })}';set role ${role};`)
    try {
      return (await query(sql, args))?.response
    } finally {
      await execute('reset role;')
    }
  }
  const pilot = (op: string, payload: unknown, actor = user, key = pilotKey, aal = 'aal2') =>
    request(
      'select api.mapnow_pilot($1::text,$2::jsonb) as response',
      [op, JSON.stringify(payload)],
      actor,
      key,
      aal,
    )
  const contact = (payload: unknown, key = formKey, role = 'anon') =>
    request(
      'select api.mapnow_request_demo($1::jsonb) as response',
      [JSON.stringify(payload)],
      user,
      key,
      'aal1',
      role,
    )
  return { pilot, contact, request, session }
}

export async function verifyLaunch(user: string, other: string, org: string, org2: string) {
  const { pilot, contact, request, session } = await installLaunch(user, other, org, org2)
  const pid = randomUUID(),
    run = randomUUID()
  const state = {
    id: pid,
    caseId: 'MN00',
    name: 'Redwood Road',
    studio: false,
    version: 1,
    layers: {},
    runs: [],
  }
  const create = { project: pid, state: JSON.stringify(state) }
  await assert.rejects(pilot('list', {}, user, ''))
  await assert.rejects(pilot('list', {}, user, formKey))
  await assert.rejects(pilot('list', {}, user, pilotKey, 'aal1'))
  assert.equal((await pilot('session', {})).active, true)
  await assert.rejects(
    pilot('create', { ...create, state: JSON.stringify({ ...state, caseId: 'CUSTOM' }) }),
  )
  assert.deepEqual(await pilot('create', create), { saved: true })
  assert.equal((await pilot('list', {})).length, 1)
  assert.deepEqual(await pilot('list', {}, other), [])
  const wb = randomUUID()
  const w = { ...state, id: wb, name: 'Wattlebend', caseId: 'WB07' }
  await pilot('create', { project: wb, state: JSON.stringify(w) })
  for (const changed of [{ caseId: 'MN00' }, { layers: { vegetation_s2: [] } }])
    await assert.rejects(
      pilot('save', {
        project: wb,
        version: 1,
        state: JSON.stringify({ ...w, version: 2, ...changed }),
      }),
    )
  await assert.rejects(
    pilot('save', {
      project: pid,
      version: 1,
      state: JSON.stringify({ ...state, version: 2, caseId: 'WB07' }),
    }),
  )
  await assert.rejects(pilot('open', { project: pid }, other))
  await assert.rejects(pilot('save', { project: pid, version: 1, state: create.state }, other))
  const doc = { ...state, version: 2, runs: [{ id: run, manifest: { 'DRAFT.zip': digest('test') } }] }
  const update = {
    project: pid,
    run,
    state: JSON.stringify(doc),
    version: 1,
    archive: Buffer.from('test').toString('base64'),
  }
  await assert.rejects(pilot('save', { ...update, archive: Buffer.from('changed').toString('base64') }))
  await assert.rejects(pilot('save', { ...update, version: 0 }))
  assert.equal((await pilot('save', update)).saved, true)
  assert.equal(await pilot('open', { project: pid }), update.state)
  assert.equal(await pilot('archive', { project: pid, run }), update.archive)
  await assert.rejects(pilot('archive', { project: pid, run }, other))
  await assert.rejects(
    pilot('save', { ...create, version: 2, state: JSON.stringify({ ...state, version: 3 }) }),
  )
  await assert.rejects(pilot('analyse', { project: pid, srid: 4326, features: [] }))
  await execute(
    `update private.project_members set expires=now()-interval '1 minute' where project_id='${pid}'`,
  )
  await assert.rejects(pilot('open', { project: pid }))
  if (process.env.MAPNOW_EXERCISE_PILOT === '1') await exercisePilot(pilot)
  await execute(`update private.pilot_access set expires=now() where actor='${user}'`)
  await assert.rejects(pilot('session', {}))
  await execute(`update private.pilot_access set expires=now()+interval '1 day' where actor='${user}';
    delete from auth.sessions where id='${session}'`)
  await assert.rejects(pilot('session', {}))
  const enquiry = {
    email: 'example@example.invalid',
    name: 'Fictional',
    organisation: 'Test',
    topic: 'brief',
    origin_hash: '1'.repeat(64),
  }
  await assert.rejects(contact(enquiry, ''))
  await assert.rejects(contact(enquiry, pilotKey))
  await assert.rejects(contact(enquiry, formKey, 'authenticated'))
  await assert.rejects(contact({ ...enquiry, topic: 'private' }))
  for (let i = 0; i < 5; i++) assert.equal(await contact(enquiry), 'received')
  assert.equal(await contact(enquiry), 'limited')
  assert.equal((await query('select count(*)::int as n from private.demo_enquiries')).n, 1)
  const options = { contacted: false, offset: 0 }
  assert.equal((await pilot('directory', {}, other)).inbox, false)
  assert.equal((await pilot('directory', {}, other)).pending, null)
  await assert.rejects(pilot('pending', {}, other))
  await assert.rejects(pilot('inbox', options, other))
  await execute(
    `insert into private.demo_managers(actor,expires) values('${other}',now()+interval '24 hours')`,
  )
  const badge = await pilot('pending', {}, other)
  assert.equal(badge.pending, 1)
  assert.ok(badge.latest > 0)
  assert.deepEqual(Object.keys(badge).sort(), ['latest', 'pending'])
  await assert.rejects(pilot('pending', {}, other, formKey))
  await assert.rejects(pilot('pending', {}, other, pilotKey, 'aal1'))
  assert.equal((await pilot('directory', {}, other)).pending, 1)
  await assert.rejects(pilot('inbox', options, other, pilotKey, 'aal1'))
  await assert.rejects(pilot('inbox', options, other, formKey))
  await assert.rejects(pilot('inbox', options, user))
  const result = await pilot('inbox', options, other)
  assert.equal(result.total, 1)
  assert.equal(result.rows[0].email, enquiry.email)
  const { id } = result.rows[0]
  await assert.rejects(pilot('erase', { id, confirm: false }, other))
  assert.deepEqual(await pilot('contacted', { id, contacted: true }, other), { updated: true })
  assert.deepEqual(await pilot('pending', {}, other), { pending: 0, latest: 0 })
  assert.equal((await pilot('directory', {}, other)).pending, 0)
  assert.equal((await pilot('inbox', { ...options, contacted: true }, other)).total, 1)
  assert.deepEqual(await pilot('erase', { id, confirm: true }, other), { updated: true })
  assert.equal((await pilot('inbox', { ...options, contacted: true }, other)).total, 0)
  await execute(`update private.demo_managers set enabled=false where actor='${other}'`)
  await assert.rejects(pilot('pending', {}, other))
  await assert.rejects(pilot('inbox', options, other))
  for (const role of ['anon', 'authenticated']) {
    for (const table of [
      'pilot_projects',
      'pilot_access',
      'pilot_archives',
      'demo_enquiries',
      'demo_managers',
      'launch_keys',
      'demo_attempts',
    ]) {
      await assert.rejects(request('select * from private.' + table, [], user, pilotKey, 'aal2', role))
    }
  }
  console.log('Launch grants, scoped archives, expiry, MFA, sign-out and enquiry quotas passed')
}

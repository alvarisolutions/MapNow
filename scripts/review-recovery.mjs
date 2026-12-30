// Rehearse backup, restoration and disposal in two fresh, in-memory PostgreSQL
// instances. This script cannot take a URL, connect to Supabase or import a live backup.
import assert from 'node:assert/strict'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { postgis } from '@electric-sql/pglite-postgis'
import { unzipSync } from 'fflate'
import { exercisePilot } from '../tests/pilot-workflow.ts'
import { pilotRequest } from '../apps/worker/pilot.ts'

assert.ok(!process.env.MAPNOW_DATABASE_URL, 'Use an isolated embedded test workspace')
assert.equal(process.argv.length, 2, 'This exercise takes no input')
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const channel = randomBytes(32).toString('hex')
const trainee = randomUUID(),
  manager = randomUUID(),
  session = randomUUID(),
  managerSession = randomUUID()
const member = await readFile('docs/launch/new-member.sql', 'utf8')
const operator = await readFile('docs/launch/enquiry-manager.sql', 'utf8')
const oneDay = "now()+interval '24 hours'"
const bind = (text, id, expiry = oneDay) =>
  text
    .replace('actor_id uuid := null;', "actor_id uuid := '" + id + "';")
    .replace('until_at timestamptz := null;', 'until_at timestamptz := ' + expiry + ';')
const provider = async (backup) => {
  const pg = new PGlite({ extensions: { postgis }, ...(backup ? { loadDataDir: backup } : {}) })
  await pg.waitReady
  return pg
}
const one = async (pg, sql, v = []) => (await pg.query(sql, v)).rows[0]
function asMember(pg, actor = trainee, token = session) {
  return (op, payload) =>
    pg.transaction(async (tr) => {
      await tr.query(
        "select set_config('test.actor',$1,true),set_config('test.jwt',$2,true),set_config('request.headers',$3,true)",
        [
          actor,
          JSON.stringify({ session_id: token, aal: 'aal2', is_anonymous: false }),
          JSON.stringify({ 'x-mapnow-gate': channel }),
        ],
      )
      await tr.exec('set local role authenticated')
      return (
        await one(tr, 'select api.mapnow_pilot($1::text,$2::jsonb) as value', [
          op,
          JSON.stringify(payload),
        ])
      ).value
    })
}
const sampleState = async (pg, id = 'MN00') =>
  (
    await one(
      pg,
      "select state_text from private.pilot_projects where actor=$1 and state_text::jsonb->>'caseId'=$2",
      [trainee, id],
    )
  ).state_text
async function seed(pg) {
  await pg.exec(
    'create extension postgis;create schema auth;create schema storage;create role authenticated;create role anon;' +
      'create table auth.users(id uuid primary key);create table auth.sessions(id uuid primary key,user_id uuid not null);' +
      "create function auth.uid() returns uuid language sql stable as $$select current_setting('test.actor')::uuid$$;" +
      "create function auth.jwt() returns jsonb language sql stable as $$select current_setting('test.jwt')::jsonb$$;" +
      'create table storage.buckets(id text primary key,name text,public boolean);',
  )
  for (const file of [
    '20261225211411_mapnow',
    '20261227132047_pilot_access',
    '20261227132132_demo_enquiries',
    '20261227143628_enquiry_inbox',
    '20261227143714_operator_access',
    '20261229140345_wattlebend_pilot',
  ]) {
    const sql = await readFile('supabase/migrations/' + file + '.sql', 'utf8')
    if (sql.trim()) await pg.exec(sql)
  }
  await pg.query('insert into auth.users values ($1),($2)', [trainee, manager])
  await pg.query('insert into auth.sessions values ($1,$2),($3,$4)', [
    session,
    trainee,
    managerSession,
    manager,
  ])
  await pg.query("insert into private.launch_keys values ('pilot',decode($1,'hex'),true)", [
    sha(channel),
  ])
  await assert.rejects(pg.exec(member), /approved Auth user/)
  await assert.rejects(pg.exec(operator), /active training member/)
  await assert.rejects(pg.exec(bind(member, trainee)), /existing organisation/)
  await assert.rejects(pg.exec(bind(member, trainee, "'infinity'")), /future expiry/)
  await assert.rejects(pg.exec(bind(member, manager, 'now()')), /future expiry/)
  const enrol = bind(member, trainee).replace(
    'new_org text := null;',
    "new_org text := 'Fictional practice';",
  )
  await pg.exec(enrol)
  await assert.rejects(pg.exec(enrol), /existing membership/)
  const { org_id: tenant } = await one(pg, 'select org_id from private.members where actor=$1', [
    trainee,
  ])
  await pg.exec(
    bind(member, manager).replace('tenant uuid := null;', "tenant uuid := '" + tenant + "';"),
  )
  await assert.rejects(
    pg.exec(bind(operator, manager, "now()+interval '2 days'")),
    /within the approved/,
  )
  await pg.exec(bind(operator, manager, "now()+interval '3 hours'"))
  const owner = asMember(pg)
  assert.equal((await owner('directory', {})).inbox, false)
  assert.equal((await asMember(pg, manager, managerSession)('directory', {})).inbox, true)
  assert.equal(
    (await one(pg, 'select count(*)::int as n from private.members where test_operator')).n,
    0,
  )
  console.log(
    'Both unfilled templates failed closed. Membership, separate operator approval and expiry checks passed.',
  )
  await exercisePilot(owner)
}
const getZip = async (broker, id, r) => {
  const file = Object.keys(r.manifest).find((n) => n.endsWith('.zip'))
  const { file: result } = await pilotRequest(
    { method: 'GET', route: '/p/' + id + '/file/' + r.id + '/' + file, query: new URLSearchParams() },
    broker,
  )
  assert.equal(sha(result.bytes), r.manifest[file])
  return result.bytes
}
let archive, expected, expectedWB
const source = await provider()
try {
  await seed(source)
  expected = await sampleState(source)
  expectedWB = await sampleState(source, 'WB07')
  archive = await source.dumpDataDir('none', true)
  assert.ok(archive.size > 0)
} finally {
  await source.close()
}
console.log('Snapshot complete. Original database closed.')
const restored = await provider(archive)
archive = undefined
try {
  const owner = asMember(restored),
    other = asMember(restored, manager, managerSession)
  const p = JSON.parse(expected)
  assert.equal(await sampleState(restored), expected)
  assert.equal(await owner('open', { project: p.id }), expected)
  assert.equal((await other('directory', {})).projects.length, 0)
  await assert.rejects(other('open', { project: p.id }))
  assert.equal(p.runs.length, 4)
  assert.equal(p.archived, true)
  assert.deepEqual(
    p.runs.map((r) => r.areas.overlapM2),
    [10500, 12900, null, 15300],
  )
  assert.equal(p.tasks[0].rerunId, p.runs[3].id)
  const wb = JSON.parse(expectedWB)
  assert.equal(await sampleState(restored, 'WB07'), expectedWB)
  assert.equal(await owner('open', { project: wb.id }), expectedWB)
  await assert.rejects(other('open', { project: wb.id }))
  assert.equal(wb.runs.length, 3)
  assert.equal(wb.runs[2].areas.overlapM2, null)
  let files = 0
  for (const example of [p, wb]) {
    for (const r of example.runs) {
      await assert.rejects(other('archive', { project: example.id, run: r.id }))
      const packed = await getZip(owner, example.id, r)
      const entries = unzipSync(packed)
      assert.deepEqual(
        Object.keys(entries).sort(),
        Object.keys(r.manifest)
          .filter((k) => !k.endsWith('.zip'))
          .sort(),
      )
      for (const [name, bytes] of Object.entries(entries)) {
        assert.equal(sha(bytes), r.manifest[name])
        files++
      }
      const manifest = JSON.parse(Buffer.from(entries['manifest.json']).toString('utf8'))
      assert.equal(manifest.projectId, example.id)
      assert.equal(manifest.runId, r.id)
    }
    assert.equal(files, example === p ? 66 : 115)
  }
  console.log(
    'Fresh restore opened seven runs and reconciled all 115 files. The second member could not read the project or its archives.',
  )
  // Reversible corruption in the isolated restore, retaining the known-good bytes.
  const r = p.runs[0],
    zip = await getZip(owner, p.id, r)
  await restored.query(
    'update private.pilot_archives set content=set_byte(content,0,0) where run_id=$1',
    [r.id],
  )
  await assert.rejects(getZip(owner, p.id, r), /integrity check/)
  await restored.query('update private.pilot_archives set content=$1 where run_id=$2', [zip, r.id])
  await getZip(owner, p.id, r)
  await restored.query('update private.members set active=false where actor=$1', [trainee])
  await assert.rejects(owner('session', {}))
  await assert.rejects(owner('archive', { project: p.id, run: r.id }))
  // Only the freshly restored, in-memory test organisation exists here.
  await restored.transaction(async (tr) => {
    const organisation = (
      await one(tr, 'select org_id from private.pilot_access where actor=$1', [trainee])
    ).org_id
    for (const statement of [
      'delete from private.pilot_archives where project_id=$1',
      'delete from private.pilot_projects where project_id=$1',
      'delete from private.project_members where project_id=$1',
      "delete from app.projects where id=$1 and kind='synthetic'",
    ])
      for (const id of [p.id, wb.id]) await tr.query(statement, [id])
    await tr.query('delete from private.demo_managers where actor=$1', [manager])
    await tr.query('delete from private.pilot_access where org_id=$1', [organisation])
    await tr.query('delete from private.members where org_id=$1', [organisation])
    await tr.query('delete from app.organisations where id=$1', [organisation])
    await tr.query('delete from auth.sessions where user_id in ($1,$2)', [trainee, manager])
    await tr.query('delete from auth.users where id in ($1,$2)', [trainee, manager])
  })
  for (const table of [
    'private.pilot_archives',
    'private.pilot_projects',
    'private.project_members',
    'private.pilot_access',
    'private.members',
    'private.demo_managers',
    'app.projects',
    'app.organisations',
    'auth.sessions',
    'auth.users',
  ]) {
    assert.equal((await one(restored, 'select count(*)::int as n from ' + table)).n, 0)
  }
  await assert.rejects(owner('open', { project: p.id }))
  await assert.rejects(other('directory', {}))
  console.log(
    'Integrity failure rejected. Repair, revocation and disposal verified in the embedded restore. No live backups or accounts used.',
  )
} finally {
  await restored.close()
}

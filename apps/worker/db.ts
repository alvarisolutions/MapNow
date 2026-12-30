import type { PGlite } from '@electric-sql/pglite'
import { AsyncLocalStorage } from 'node:async_hooks'
import { readFileSync, mkdirSync } from 'node:fs'
import pg from 'pg'

export const root = process.env.MAPNOW_HOME || '.mapnow'
type RequestWorkspace = {
  directory: string
  measure: (features: any[], srid: number, complete: boolean) => Promise<any>
}
// A serverless process can handle concurrent requests. No paths or identities
// from an invited exercise are kept in shared process state.
export const requestWorkspace = new AsyncLocalStorage<RequestWorkspace>()
const url = process.env.MAPNOW_DATABASE_URL
if (url && !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname))
  throw Error('Only local synthetic databases are supported')
const pool = url ? new pg.Pool({ connectionString: url, max: 3 }) : undefined
let embedded: PGlite | undefined
export const engine = pool ? 'Local PostgreSQL' : 'Embedded PostgreSQL'
export async function init() {
  mkdirSync(root, { recursive: true })
  if (!pool) {
    const { PGlite } = await import('@electric-sql/pglite')
    const { postgis } = await import('@electric-sql/pglite-postgis')
    embedded = new PGlite({ extensions: { postgis } })
    await embedded.waitReady
    await embedded.exec('create extension if not exists postgis;')
  }
  const sql = readFileSync('apps/worker/spatial.sql', 'utf8')
  if (pool) await pool.query(sql)
  else await embedded!.exec(sql)
  const version = await query('select postgis_version() as version')
  console.log(engine, '· PostGIS', version.version)
}
export async function query(sql: string, args: any[] = []): Promise<any> {
  const res = pool ? await pool.query(sql, args) : await embedded!.query(sql, args)
  return res.rows[0]
}
export async function execute(sql: string) {
  if (!embedded) throw Error('Embedded tests only')
  await embedded.exec(sql)
}
export async function close() {
  await pool?.end()
  await embedded?.close()
}
export async function analyse(features: any[], srid: number, complete = false) {
  const isolated = requestWorkspace.getStore()
  if (isolated) return isolated.measure(features, srid, complete)
  const row = await query('select geo.analysis($1::jsonb,$2::int,$3::bool) as analysis', [
    JSON.stringify(features),
    srid,
    complete,
  ])
  if (!row?.analysis?.areas || !row.analysis.shapes)
    throw Error('Spatial analysis returned no result. Reopen the workspace before continuing.')
  return row.analysis
}

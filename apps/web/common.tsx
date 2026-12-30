import { useEffect, useRef, type ReactNode } from 'react'
import { X, CheckCircle2, AlertTriangle } from 'lucide-react'
import type { Project, Run } from '../../packages/contracts'
export const pilot = import.meta.env.VITE_MAPNOW_PILOT === 'enabled'

function endpoint(path: string) {
  if (!pilot) return '/api' + path
  const url = new URL(path, location.origin)
  url.searchParams.set('route', url.pathname)
  return '/api/workspace?' + url.searchParams.toString()
}

export class RequestError extends Error {
  constructor(
    message: string,
    readonly transient = false,
    readonly status?: number,
  ) {
    super(message)
  }
}
export async function api<T = any>(path: string, body?: any, signal?: AbortSignal): Promise<T> {
  const file = body instanceof File
  const res = await fetch(endpoint(path), {
    cache: 'no-store',
    signal,
    ...(body === undefined
      ? {}
      : {
          method: 'POST',
          headers: {
            'Content-Type': file ? 'application/octet-stream' : 'application/json',
            'X-MapNow': pilot ? 'pilot' : 'local',
          },
          body: file ? body : JSON.stringify(body),
        }),
  }).catch(() => {
    throw new RequestError('Could not connect to MapNow. Check your connection and try again.', true)
  })
  if (res.status === 401 && pilot) {
    location.replace('/sign-in?expired')
    throw new RequestError('Sign in again to continue.')
  }
  const data = await res.json().catch(() => undefined)
  if (!res.ok || data == null) {
    const retry = res.status === 408 || res.status === 429 || res.status >= 500 || res.ok
    const reason =
      res.status === 403
        ? 'Access is unavailable for this project.'
        : 'MapNow could not load this request. Try again or return to Projects.'
    throw new RequestError(typeof data?.message === 'string' ? data.message : reason, retry, res.status)
  }
  return data
}
export function go(path: string) {
  history.pushState({}, '', path)
  window.dispatchEvent(new Event('popstate'))
}
export const command = (p: Project, cmd: string, values: any = {}) =>
  api('/p/' + p.id + '/' + cmd, { version: p.version, ...values })
export const link = (p: Project, tab = 'map') => '/p/' + p.id + '/' + tab
export function file(p: Project, r: Run, end: string) {
  const key = Object.keys(r.manifest).find((k) => k.endsWith(end))
  return key ? endpoint('/p/' + p.id + '/file/' + r.id + '/' + key) : ''
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="row between">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Status({ hold = false, children }: { hold?: boolean; children: ReactNode }) {
  return (
    <span className={'badge ' + (hold ? 'warn' : '')}>
      {hold ? <AlertTriangle /> : <CheckCircle2 />}
      {children}
    </span>
  )
}
export function error(e: any) {
  window.dispatchEvent(new CustomEvent('notice', { detail: e.message || String(e) }))
}
export function download(value: any, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export type Props = { p: Project; setProject: (p: Project) => void }

import { useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { api, go, RequestError } from './common'
import styles from './EnquiryAlert.module.css'

type Indicator = { pending: number; latest: number }

// Only mounted for a granted operator. Never fetch names or addresses here.
// Do not issue background requests from a hidden window or queue old responses.
export function EnquiryAlert({
  count,
  change,
}: {
  count?: number
  change: (n: number | null | undefined) => void
}) {
  const [message, say] = useState('')
  const current = useRef({ count, change })
  current.current = { count, change }
  useEffect(() => {
    let last: Indicator | undefined
    let timer: number | undefined
    let hide: number | undefined
    let unavailable = false
    function announce(text: string) {
      clearTimeout(hide)
      say(text)
      if (text) hide = window.setTimeout(() => say(''), 8500)
    }
    let active: AbortController | undefined
    let live = true
    function stop() {
      clearTimeout(timer)
      active?.abort()
      active = undefined
    }
    async function refresh() {
      stop()
      if (!live || document.visibilityState !== 'visible' || !document.hasFocus()) return
      const controller = new AbortController()
      active = controller
      try {
        const status = await api<Indicator>('/enquiries/pending', undefined, controller.signal)
        if (!live || controller.signal.aborted) return
        const more =
          status.pending > (last?.pending ?? current.current.count ?? status.pending) ||
          (last && status.latest > last.latest && status.pending > 0)
        if (more) announce('New demo enquiry. ' + status.pending + ' awaiting follow-up.')
        else if (unavailable || !status.pending || last?.pending !== status.pending) announce('')
        unavailable = false
        current.current.change(status.pending)
        last = status
      } catch (e) {
        if (!live || controller.signal.aborted) return
        if (e instanceof RequestError && e.status === 403) {
          live = false
          current.current.change(null)
          return
        }
        current.current.change(undefined)
        if (!unavailable) announce('Enquiry count unavailable. Retrying automatically.')
        unavailable = true
      } finally {
        if (live && !controller.signal.aborted) timer = window.setTimeout(refresh, 45000)
      }
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('blur', stop)
    window.addEventListener('focus', refresh)
    window.addEventListener('mapnow-inbox-changed', refresh)
    void refresh()
    return () => {
      live = false
      clearTimeout(hide)
      stop()
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('blur', stop)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('mapnow-inbox-changed', refresh)
    }
  }, [])
  const title =
    count == null
      ? 'Enquiry count unavailable'
      : count + ' new ' + (count === 1 ? 'enquiry' : 'enquiries')
  return (
    <>
      <button
        className={styles.alert}
        aria-label={title + '. Open inbox'}
        title={title}
        onClick={() => {
          say('')
          if (location.pathname === '/enquiries') window.dispatchEvent(new Event('mapnow-open-inbox'))
          else go('/enquiries')
        }}
      >
        <Bell aria-hidden="true" />
        {count !== 0 && <b>{count == null ? '?' : count > 99 ? '99+' : count}</b>}
      </button>
      <div role="status" aria-live="polite" aria-atomic="true" className={styles.announce}>
        {message}
      </div>
    </>
  )
}

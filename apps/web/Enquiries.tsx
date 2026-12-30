import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Copy, RefreshCw, Trash2, Undo2 } from 'lucide-react'
import { api, Dialog, go } from './common'
import styles from './Enquiries.module.css'

const labels = {
  workflow: 'Whole workflow',
  brief: 'Preparing a brief',
  revision: 'Design revisions',
  report: 'Checking a report',
  coverage: 'Survey coverage',
}
type Entry = {
  id: string
  name: string
  email: string
  organisation: string
  topic: keyof typeof labels
  created_at: string
  contacted_at: string | null
}
type Page = { rows: Entry[]; total: number }
const when = (value: string) =>
  new Date(value).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })
export function Enquiries() {
  const [contacted, select] = useState(false)
  const [offset, move] = useState(0)
  const [version, refresh] = useState(0)
  const [page, show] = useState<Page>()
  const [error, fail] = useState('')
  const [message, notify] = useState('')
  const [busy, wait] = useState(false)
  const [remove, confirm] = useState<Entry>()
  const [copied, copy] = useState('')
  useEffect(() => {
    function openNew() {
      select(false)
      move(0)
      notify('')
      refresh((v) => v + 1)
    }
    window.addEventListener('mapnow-open-inbox', openNew)
    return () => window.removeEventListener('mapnow-open-inbox', openNew)
  }, [])
  useEffect(() => {
    let current = true
    show(undefined)
    fail('')
    copy('')
    api<Page>('/enquiries?contacted=' + (contacted ? 'yes' : 'no') + '&offset=' + offset)
      .then((result) => {
        if (!current) return
        if (!result.rows.length && offset > 0) move(Math.max(0, offset - 25))
        else show(result)
      })
      .catch((e) => {
        if (current) fail(e.message)
      })
    return () => {
      current = false
    }
  }, [offset, contacted, version])

  async function save(row: Entry, erase = false) {
    if (busy) return
    wait(true)
    fail('')
    notify('')
    try {
      await api(
        '/enquiries',
        erase ? { id: row.id, confirm: true } : { id: row.id, contacted: !contacted },
      )
      window.dispatchEvent(new Event('mapnow-inbox-changed'))
      notify(
        erase
          ? 'Enquiry removed.'
          : contacted
            ? 'Enquiry returned to New.'
            : 'Marked as contacted. No email was sent.',
      )
      refresh((v) => v + 1)
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Unable to save the change.')
    } finally {
      wait(false)
      confirm(undefined)
    }
  }
  function filter(next: boolean) {
    if (next === contacted) return
    show(undefined)
    notify('')
    move(0)
    select(next)
  }
  return (
    <main className={'page ' + styles.view}>
      <div className="row between wrap">
        <button className="link" onClick={() => go('/projects')}>
          <ArrowLeft /> Projects
        </button>
        <button
          className="outline"
          disabled={busy}
          onClick={() => {
            notify('')
            refresh((v) => v + 1)
          }}
        >
          <RefreshCw />
          Refresh
        </button>
      </div>
      <div className={styles.heading}>
        <h1>Demo enquiries</h1>
        <p>
          Use these details only to arrange the requested demonstration. Reply
          from your business email, then mark the request as contacted.
        </p>
      </div>
      <div className="row between wrap">
        <div className="row" role="group" aria-label="Enquiry status">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              aria-pressed={v === contacted}
              disabled={busy}
              className={v === contacted ? 'primary' : 'outline'}
              onClick={() => filter(v)}
            >
              {v ? 'Contacted' : 'New'}
            </button>
          ))}
        </div>
        {page && (
          <span>
            {page.total} {page.total === 1 ? 'enquiry' : 'enquiries'}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className={styles.warning}>
          {error} Refresh the list to try again.
        </p>
      )}
      {message && (
        <p role="status" className={styles.receipt}>
          {message}
        </p>
      )}
      {!page && !error && <p role="status">Checking requests…</p>}
      {page?.rows.length === 0 && (
        <section className={'card ' + styles.empty}>
          <h2>{contacted ? 'No contacted requests yet' : 'No new enquiries'}</h2>
          <p>
            {contacted
              ? 'Requests you mark as contacted will appear here.'
              : 'Visitors can request a demonstration on the MapNow page.'}
          </p>
        </section>
      )}
      {page && page.rows.length > 0 && (
        <>
          <ul className={styles.list} aria-label="Demo requests">
            {page.rows.map((row) => (
              <li className={styles.entry} key={row.id}>
                <div className={styles.identity}>
                  <h2>{row.name}</h2>
                  <p>{row.organisation}</p>
                  <button
                    className={styles.copy}
                    title="Copy work email"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(row.email)
                        copy(row.id)
                        notify('Work email copied.')
                      } catch {
                        fail('Select the email address and copy it manually.')
                      }
                    }}
                  >
                    {copied === row.id ? <Check /> : <Copy />}
                    <span>{row.email}</span>
                  </button>
                </div>
                <div className={styles.request}>
                  <strong>{labels[row.topic]}</strong>
                  <p>Requested {when(row.created_at)}</p>
                  {row.contacted_at && <p>Contacted {when(row.contacted_at)}</p>}
                </div>
                <div className="row wrap">
                  <button className="outline" disabled={busy} onClick={() => save(row)}>
                    {contacted ? (
                      <>
                        <Undo2 />
                        Return to New
                      </>
                    ) : (
                      <>
                        <Check />
                        Mark contacted
                      </>
                    )}
                  </button>
                  <button
                    disabled={busy}
                    aria-label={'Remove enquiry from ' + row.name}
                    onClick={() => confirm(row)}
                  >
                    <Trash2 />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {page.total > 25 && (
            <div className="row between wrap">
              <button disabled={busy || offset === 0} onClick={() => move(offset - 25)}>
                <ArrowLeft />
                Previous
              </button>
              <span>
                {offset + 1}–{offset + page.rows.length} of {page.total}
              </span>
              <button disabled={busy || offset + 25 >= page.total} onClick={() => move(offset + 25)}>
                Next
                <ArrowRight />
              </button>
            </div>
          )}
        </>
      )}
      {remove && (
        <Dialog
          title="Remove this enquiry?"
          close={() => {
            if (!busy) confirm(undefined)
          }}
        >
          <p className={styles.confirm}>
            This removes the request from <strong>{remove.name}</strong> at {remove.organisation} and
            their contact details from this register. You can’t undo this in MapNow.
          </p>
          <div className="row">
            <button className="outline" disabled={busy} onClick={() => confirm(undefined)}>
              Cancel
            </button>
            <button className={styles.remove} disabled={busy} onClick={() => save(remove, true)}>
              <Trash2 />
              Remove enquiry
            </button>
          </div>
        </Dialog>
      )}
    </main>
  )
}

import { useEffect, useState, useRef } from 'react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react'
import styles from './SignIn.module.css'

const labels = {
  email: [
    'Sign in to MapNow',
    'Use the email address on your invitation. Your pilot is for fictional exercises only.',
  ],
  code: [
    'Check your email',
    'If this address has access, you’ll receive a one-time code. Enter it below.',
  ],
  enrol: [
    'Set up an authenticator',
    'Scan this QR code with your authenticator app. Enter the six digits shown for MapNow.',
  ],
  verify: ['Verify your sign-in', 'Enter the six digits from your authenticator app.'],
}
type Step = keyof typeof labels
type Setup = { id: string; qr?: string; secret?: string }

const url = import.meta.env.VITE_PILOT_URL as string
const key = import.meta.env.VITE_PILOT_PUBLIC_KEY as string
const ready = /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) && key?.startsWith('sb_publishable_')

export function SignIn() {
  const [step, move] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [digits, setDigits] = useState('')
  const [setup, setSetup] = useState<Setup>()
  const [busy, setBusy] = useState(false)
  const [message, warn] = useState(
    new URLSearchParams(location.search).get('closed') === 'local'
      ? 'You’re signed out on this device. We couldn’t confirm that the remote session ended. Ask your coordinator to check access.'
      : new URLSearchParams(location.search).has('expired')
        ? 'Sign in again to reopen your workspace.'
        : '',
  )
  const client = useRef<SupabaseClient | null>(null)
  const input = useRef<HTMLInputElement>(null)
  function auth() {
    client.current ??= createClient(url, key, {
      auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: false },
    })
    return client.current.auth
  }
  function change(next: Step) {
    setDigits('')
    warn('')
    move(next)
  }
  useEffect(() => {
    input.current?.focus()
  }, [step])
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    warn('')
    try {
      const service = auth()
      if (step === 'email') {
        const { error } = await service.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: false },
        })
        if (error && (error.status === 429 || !error.status || error.status >= 500)) {
          warn('Email sign-in is unavailable. Wait a minute and try again.')
          return
        }
        change('code')
        return
      }
      if (step === 'code') {
        const verification = await service.verifyOtp({
          type: 'email',
          email: email.trim(),
          token: digits,
        })
        if (verification.error || !verification.data.session) {
          warn('Check your email code or request a new one.')
          return
        }
        const factors = await service.mfa.listFactors()
        if (factors.error) throw factors.error
        const current = factors.data.totp.find((f) => f.status === 'verified')
        if (current) {
          setSetup({ id: current.id })
          change('verify')
        } else {
          const enrol = await service.mfa.enroll({
            factorType: 'totp',
            issuer: 'MapNow',
            friendlyName: 'MapNow ' + Date.now(),
          })
          if (enrol.error) throw enrol.error
          setSetup({ id: enrol.data.id, qr: enrol.data.totp.qr_code, secret: enrol.data.totp.secret })
          change('enrol')
        }
        return
      }
      if (!setup) throw Error('Missing factor')
      const confirmation = await service.mfa.challengeAndVerify({ factorId: setup.id, code: digits })
      if (confirmation.error || !confirmation.data.access_token) {
        warn('Check the current six-digit code in your authenticator and try again.')
        setDigits('')
        return
      }
      const result = await fetch('/api/workspace?route=/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-MapNow': 'pilot' },
        body: JSON.stringify({ accessToken: confirmation.data.access_token }),
        signal: AbortSignal.timeout(24000),
      })
      if (!result.ok || (await result.json()).active !== true) {
        await reset()
        warn('Couldn’t open the pilot. Ask your coordinator to check your invitation and expiry date.')
        return
      }
      location.replace('/projects')
    } catch {
      warn('Sign-in could not finish. Check the connection and try again.')
    } finally {
      setBusy(false)
    }
  }
  async function reset() {
    setBusy(true)
    try {
      if (step === 'enrol' && setup)
        await auth()
          .mfa.unenroll({ factorId: setup.id })
          .catch(() => undefined)
      if (client.current) await client.current.auth.signOut({ scope: 'local' }).catch(() => undefined)
    } finally {
      client.current = null
      setSetup(undefined)
      change('email')
      setBusy(false)
    }
  }
  return (
    <main className={styles.page}>
      <a href="/" className={styles.brand}>
        <img src="/mark.svg" alt="" width={38} height={38} />
        MapNow
      </a>
      <section className={styles.card}>
        <span className={styles.kicker}>
          <ShieldCheck />
          Invitation only
        </span>
        <h1>{labels[step][0]}</h1>
        {ready ? (
          <form onSubmit={submit} aria-busy={busy}>
            <p>{labels[step][1]}</p>
            {step === 'enrol' && setup?.qr && (
              <div className={styles.qr}>
                <img alt="Authenticator setup code" src={setup.qr} width={188} height={188} />
                <details>
                  <summary>Enter the key manually</summary>
                  <code>{setup.secret}</code>
                </details>
              </div>
            )}
            {step === 'email' ? (
              <label>
                Work email
                <input
                  required
                  ref={input}
                  type="email"
                  maxLength={254}
                  value={email}
                  autoComplete="email"
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            ) : (
              <label>
                {step === 'code' ? 'Email code' : 'Authenticator code'}
                <input
                  key={step}
                  ref={input}
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={digits}
                  minLength={6}
                  maxLength={step === 'code' ? 10 : 6}
                  pattern="[0-9]+"
                  onChange={(e) => setDigits(e.target.value.replace(/\D/g, ''))}
                />
              </label>
            )}
            {message && (
              <p className={styles.notice} role="alert">
                {message}
              </p>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? 'Please wait…'
                : step === 'email'
                  ? 'Send sign-in code'
                  : step === 'code'
                    ? 'Continue'
                    : 'Verify and open'}{' '}
              <ArrowRight />
            </button>
            {step !== 'email' && (
              <button type="button" disabled={busy} onClick={reset}>
                <ArrowLeft />
                Start again
              </button>
            )}
          </form>
        ) : (
          <p>Pilot sign-in is unavailable. Your coordinator can confirm when access opens.</p>
        )}
        <a className="link" href="/#training">
          Watch the public walkthrough
        </a>
      </section>
      <p>Internal drafts only · Powered by Catalise</p>
    </main>
  )
}

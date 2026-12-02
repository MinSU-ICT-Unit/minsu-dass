import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

export function SetPassword() {
  const [email, setEmail] = useState<string | null | undefined>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    document.title = 'Set your password'
    if (!supabase) { setEmail(null); return }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  return <main className="grid min-h-dvh place-items-center px-4">
    <form className="panel w-full max-w-md space-y-4 p-6" onSubmit={async event => {
      event.preventDefault()
      if (!supabase || !email || busy) return
      const fields = new FormData(event.currentTarget)
      const password = String(fields.get('password'))
      if (password !== fields.get('confirm')) { setError('Passwords must match.'); return }
      setBusy(true)
      setError('')
      try {
        const result = await supabase.auth.updateUser({ password })
        if (result.error) setError(result.error.message)
        else window.location.replace('/')
      } catch {
        setError('Could not set your password. Try again.')
      } finally {
        setBusy(false)
      }
    }}>
      <h1 className="form-title">Set your password</h1>
      {email === undefined ? <p role="status">Checking invitation…</p>
        : !email ? <p role="alert">This invitation is unavailable. Ask a super administrator for a new link.</p>
        : <>
          <p>Set the sign-in password for <strong>{email}</strong>.</p>
          <label className="form-field"><span>Password</span><input name="password" type="password" autoComplete="new-password" minLength={8} required/></label>
          <label className="form-field"><span>Confirm password</span><input name="confirm" type="password" autoComplete="new-password" minLength={8} required/></label>
          <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save password and open dashboard'}</button>
        </>}
      {error && <p role="alert">{error}</p>}
      <a href="/" className="text-brand underline">Return to sign-in</a>
    </form>
  </main>
}

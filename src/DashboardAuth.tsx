import { useEffect, useState, type ReactNode } from 'react'
import { supabase, supabaseConfigError } from './lib/supabase'
import { Feedback } from './components/ui/feedback'
import { AppLogo, type Branding } from './AppSettings'

export type DashboardAccess = {
  userId: string
  name: string
  email: string
  role: string
  campusId: string | null
  campuses: { id: string; name: string; code: string; location: string }[]
  colleges: { name: string; code: string; campus_id: string; programs: { name: string; code: string | null }[] }[]
  administrators: { full_name: string; email: string; role: string; campus_id: string | null; status: string }[]
  terms: { id: string; code: string; academic_year: string; semester: 'S1' | 'S2' | 'MY'; starts_on: string | null; ends_on: string | null; is_active: boolean }[]
}

export function DashboardAuth({ children, branding }: { children: (access: DashboardAccess) => ReactNode; branding: Branding }) {
  const [userId, setUserId] = useState<string | null | undefined>()
  const [access, setAccess] = useState<DashboardAccess | null>(null)
  const [loadError, setLoadError] = useState('')
  const [signInError, setSignInError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!userId || access?.userId !== userId) {
      document.title = `Sign in | ${branding.app_name}`
    }
  }, [userId, access, branding.app_name])

  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId || !supabase) return
    const client = supabase
    let current = true
    async function load() {
      setLoadError('')
      const membership = await client.from('administrators').select('full_name,email,role,campus_id,status').eq('user_id', userId).maybeSingle()
      if (!current) return
      if (membership.error) { setLoadError(membership.error.message); return }
      if (membership.data?.status !== 'active') { setLoadError('This account does not have active dashboard access.'); return }
      const [campuses, colleges, admins, terms] = await Promise.all([
        client.from('campuses').select('id,name,code,location').order('name'),
        client.from('colleges').select('name,code,campus_id,programs(name,code)').order('name'),
        client.from('administrators').select('full_name,email,role,campus_id,status').order('full_name'),
        client.from('academic_term_catalog').select('id,code,academic_year,semester,starts_on,ends_on,is_active'),
      ])
      if (!current) return
      const error = campuses.error ?? colleges.error ?? admins.error ?? terms.error
      if (error) { setLoadError(error.message); return }
      setAccess({ userId: userId!, name: membership.data.full_name, email: membership.data.email,
        role: membership.data.role, campusId: membership.data.campus_id,
        campuses: campuses.data ?? [], colleges: colleges.data ?? [], administrators: admins.data ?? [],
        terms: (terms.data ?? []) as DashboardAccess['terms'] })
    }
    void load()
    return () => { current = false }
  }, [userId])

  if (!supabase) return <main className="p-6">
    <h1 className="form-title">Dashboard sign-in is unavailable</h1>
    <p>{supabaseConfigError}</p>
    <p>For Vercel, set the variable in the affected deployment environment and redeploy. For local development, update your <code>.env</code> file and restart Vite.</p>
  </main>
  if (userId === undefined) return <main className="p-6" role="status">Checking session…</main>
  if (userId && access?.userId === userId) return children(access)
  if (userId) return <main className="p-6"><p role="status">{loadError || 'Loading dashboard access…'}</p>
    {loadError && <button className="outline-button" onClick={() => { void supabase!.auth.signOut() }}>Sign out</button>}
  </main>

  return <main className="grid min-h-dvh place-items-center px-4 py-8">
    <form className="panel w-full max-w-md space-y-4 p-6 sm:p-8" onSubmit={async e => {
      e.preventDefault()
      const fields = new FormData(e.currentTarget)
      setBusy(true)
      setSignInError('')
      try {
        const { error } = await supabase!.auth.signInWithPassword({ email: String(fields.get('email')).trim(), password: String(fields.get('password')) })
        if (error) setSignInError(error.message)
      } finally { setBusy(false) }
    }}>
      <header className="space-y-2">
        <AppLogo url={branding.logo_url} className="size-12"/>
        <h1 className="form-title">Sign in to {branding.app_name}</h1>
        {branding.app_subtitle && <p className="m-0 text-slate-600">{branding.app_subtitle}</p>}
      </header>
      <label className="form-field"><span>Email</span><input name="email" type="email" autoComplete="username" required /></label>
      <label className="form-field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="primary-button w-full justify-center" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <Feedback message={signInError} kind="error" onClose={() => setSignInError('')}/>
    </form>
  </main>
}

import { useEffect, useState } from 'react'
import { Command } from 'lucide-react'
import { supabase } from './lib/supabase'
import { Feedback } from './components/ui/feedback'

export type Branding = { app_name: string; app_subtitle: string; logo_url: string }

const defaults: Branding = {
  app_name: 'MinSU Admin',
  app_subtitle: 'University assessment portal',
  logo_url: '',
}

export function useBranding() {
  const [branding, setBranding] = useState(defaults)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(Boolean(supabase))
  useEffect(() => {
    if (!supabase) return
    let live = true
    void supabase.from('app_settings').select('app_name,app_subtitle,logo_url').eq('id', true).single().then(result => {
      if (!live) return
      if (result.error) {
        setError(['42P01', 'PGRST205'].includes(result.error.code)
          ? 'Apply Supabase migration 202612010008_app_settings.sql to enable branding settings.'
          : result.error.message)
      } else setBranding(result.data)
      setLoading(false)
    })
    return () => { live = false }
  }, [])
  return { branding, setBranding, error, loading }
}

function logoAddress(value: string) {
  try { return new URL(value).protocol === 'https:' ? value : '' }
  catch { return '' }
}

export function AppLogo({ url, className = 'size-10' }: { url: string; className?: string }) {
  return <LogoImage key={url} url={logoAddress(url)} className={className}/>
}

function LogoImage({ url, className }: { url: string; className: string }) {
  const [failed, setFailed] = useState(false)
  return <span className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-lg ${url && !failed ? 'bg-white' : 'bg-brand text-white'} ${className}`}>
    {url && !failed
      ? <img src={url} alt="" className="size-full object-contain" referrerPolicy="no-referrer" onError={() => setFailed(true)}/>
      : <Command size={18} aria-hidden="true"/>}
  </span>
}

export function AppSettings({ branding, onSave, error, loading }: {
  branding: Branding; onSave: (branding: Branding) => void; error: string; loading: boolean
}) {
  const [draft, setDraft] = useState(branding)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)
  useEffect(() => { setDraft(branding) }, [branding])
  return <form className="panel max-w-2xl space-y-4" onSubmit={async event => {
    event.preventDefault()
    if (!supabase || busy || loading || error) return
    const next = { app_name: draft.app_name.trim(), app_subtitle: draft.app_subtitle.trim(), logo_url: draft.logo_url.trim() }
    if (!next.app_name || (next.logo_url && !logoAddress(next.logo_url))) {
      setFeedback({ kind: 'error', message: 'Enter an app name and use an HTTPS address for the logo.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const result = await supabase.from('app_settings').update(next).eq('id', true).select('app_name,app_subtitle,logo_url').single()
      if (result.error) setFeedback({ kind: 'error', message: result.error.message })
      else {
        onSave(result.data)
        setFeedback({ kind: 'success', message: 'App branding saved.' })
      }
    } catch {
      setFeedback({ kind: 'error', message: 'Could not save app branding. Please try again.' })
    } finally { setBusy(false) }
  }}>
    <h2 className="form-title">App branding</h2>
    {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-red-800">{error}</p>}
    <label className="form-field"><span>App name</span><input required maxLength={80} value={draft.app_name} onChange={e => setDraft({ ...draft, app_name: e.target.value })}/></label>
    <label className="form-field"><span>App subtitle</span><input maxLength={160} value={draft.app_subtitle} onChange={e => setDraft({ ...draft, app_subtitle: e.target.value })}/></label>
    <label className="form-field"><span>App logo URL</span><input type="url" maxLength={2048} placeholder="https://example.com/logo.png" value={draft.logo_url} onChange={e => setDraft({ ...draft, logo_url: e.target.value })}/></label>
    <div className="flex items-center gap-3 rounded-lg border border-slate-200 p-4">
      <AppLogo url={draft.logo_url}/>
      <div className="min-w-0 break-words"><p className="m-0 font-semibold">{draft.app_name || 'App name'}</p>{draft.app_subtitle && <p className="m-0 text-slate-600">{draft.app_subtitle}</p>}</div>
    </div>
    <button className="primary-button" disabled={busy || loading || Boolean(error)}>{busy ? 'Saving…' : 'Save settings'}</button>
    {feedback && <Feedback {...feedback} onClose={() => setFeedback(null)}/>}
  </form>
}

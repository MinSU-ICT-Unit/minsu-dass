import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const key = (publishableKey === 'your-supabase-publishable-key' ? undefined : publishableKey)
  || import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

export const supabaseConfigError = !url || url === 'https://your-project.supabase.co'
  ? 'Set VITE_SUPABASE_URL to your Supabase project URL.'
  : !key
    ? 'Set VITE_SUPABASE_PUBLISHABLE_KEY to your project’s publishable key, or VITE_SUPABASE_ANON_KEY to its legacy anon key.'
    : null

export const supabase = supabaseConfigError ? null : createClient(url, key)

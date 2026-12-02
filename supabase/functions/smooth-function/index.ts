import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors'

const roles = ['super_admin', 'campus_admin', 'registrar', 'admissions']
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: corsHeaders })

async function provisionAdministrator(request: Request) {
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
  if (!token) return json({ error: 'Sign in to continue.' }, 401)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return json({ error: 'Supabase service credentials are unavailable to this Edge Function.' }, 503)
  const service = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: { user }, error: authError } = await service.auth.getUser(token)
  if (authError || !user) return json({ error: 'Sign in to continue.' }, 401)

  const caller = await service.from('administrators').select('user_id')
    .eq('user_id', user.id).eq('role', 'super_admin').eq('status', 'active').maybeSingle()
  if (caller.error) return json({ error: 'Could not verify administrator access.' }, 500)
  if (!caller.data) return json({ error: 'An active super administrator must add accounts.' }, 403)

  const body = await request.json().catch(() => null)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const role = body?.role
  const campusId = role === 'super_admin' ? null : body?.campusId
  if (!name || name.length > 160 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !roles.includes(role)) {
    return json({ error: 'Enter a valid name, email address, and administrator role.' }, 400)
  }
  if (role !== 'super_admin') {
    if (typeof campusId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(campusId)) {
      return json({ error: 'Choose a campus for this role.' }, 400)
    }
    const campus = await service.from('campuses').select('id').eq('id', campusId).maybeSingle()
    if (campus.error) return json({ error: 'Could not verify the selected campus.' }, 500)
    if (!campus.data) return json({ error: 'The selected campus does not exist.' }, 400)
  }

  const existing = await service.rpc('find_administrator_auth_user', { target_email: email })
  if (existing.error?.code === '21000') return json({ error: 'More than one Auth account uses this email. Resolve the duplicate in Supabase Auth before linking access.' }, 409)
  if (existing.error) return json({ error: 'Could not look up the Auth account.' }, 500)
  let userId = existing.data as string | null
  const membership = service.from('administrators').select('user_id,email')
  const duplicate = await membership.eq('email', email).maybeSingle()
  if (duplicate.error) return json({ error: 'Could not look up administrator membership.' }, 500)
  if (duplicate.data) return json({ error: 'This email already has an administrator record.' }, 409)

  let invited = false
  if (!userId) {
    const configuredUrl = Deno.env.get('ADMIN_INVITE_REDIRECT_URL')
    if (!configuredUrl) return json({ error: 'Set ADMIN_INVITE_REDIRECT_URL in Supabase Edge Function secrets before inviting new users.' }, 503)
    const invite = await service.auth.admin.inviteUserByEmail(email, { redirectTo: configuredUrl })
    if (invite.error || !invite.data.user) return json({ error: invite.error?.message ?? 'Could not send the invitation.' }, 400)
    userId = invite.data.user.id
    invited = true
  }

  const saved = await service.from('administrators')
    .insert({ user_id: userId, full_name: name, email, role, campus_id: campusId, status: 'active' })
    .select('full_name,email,role,campus_id,status').single()
  if (saved.error?.code === '23505') return json({ error: 'This account already has an administrator record.' }, 409)
  if (saved.error) return json({ error: invited
    ? 'The invitation was sent, but dashboard access could not be saved. Retry to link the Auth account.'
    : 'Could not save dashboard access. Please retry.' }, 500)
  return json({ administrator: saved.data, invited }, 201)
}

Deno.serve(request => provisionAdministrator(request).catch(error => {
  console.error('Administrator provisioning failed', error)
  return json({ error: 'Administrator provisioning failed. Check the Edge Function logs in Supabase.' }, 500)
}))

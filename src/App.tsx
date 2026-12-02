import { SetPassword } from './SetPassword'
import { FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js'
import { ProgramSubmissions, useSubmissionOverview } from './SubmissionOverview'
import { navigateView, updateViewParams, useViewUrl } from './lib/viewUrl'
import { useTablePage } from './components/ui/table-pagination'
import { Feedback } from './components/ui/feedback'
import { AppLogo, AppSettings, useBranding, type Branding } from './AppSettings'
import { DashboardAuth, type DashboardAccess } from './DashboardAuth'
import { PublicSurvey } from './PublicSurvey'
import { supabase } from './lib/supabase'
import { FormSelect, DatePicker } from './components/ui/form-controls'
import { Surveys } from './Surveys'
import type { ReactNode } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { Building2, GraduationCap, BookOpen, Users, CalendarDays, Plus, Search, MapPin, X, LayoutDashboard, ArrowUpDown, ClipboardList, Settings, ChartNoAxesColumn, Pencil, Trash2, Menu, LogOut, ArrowRight } from 'lucide-react'

type Campus = { id: number; name: string; code: string; location: string; colleges: number; students: number }
type College = { id: number; campus: string; name: string; code: string; programs: string[] }
const adminRoles = {
  super_admin: 'Super administrator',
  campus_admin: 'Campus administrator',
  registrar: 'Registrar',
  admissions: 'Admissions officer',
} as const

type Admin = { id: number; name: string; email: string; role: string; campus: string; status: string }
const semesters = { S1: 'First Semester', S2: 'Second Semester', MY: 'Midyear' } as const
type Semester = keyof typeof semesters
const termCode = (year: string, semester: Semester) => `AY${year}-${semester}`
type Year = { id: number; label: string; semester: Semester; starts: string; ends: string; active: boolean }

const sections = [
  { title: 'Dashboard', links: [{ label: 'Overview', icon: LayoutDashboard }] },
  { title: 'University management', links: [{ label: 'Admins', icon: Users }, { label: 'Campuses', icon: Building2 }, { label: 'Colleges', icon: GraduationCap }, { label: 'Programs', icon: BookOpen }, { label: 'Academic terms', icon: CalendarDays }] },
  { title: 'Survey management', links: [{ label: 'Assessments', icon: ClipboardList }, { label: 'Reports', icon: ChartNoAxesColumn }] },
  { title: 'Configuration', links: [{ label: 'Settings', icon: Settings }] },
]

const heading: Record<string, [string, string]> = {
  Overview: ['University overview', 'Review campus coverage, administrator accounts, and the current academic term.'],
  Admins: ['Administrators', 'Manage administrator accounts, roles, and campus access.'],
  Campuses: ['Campuses', 'View campus locations and manage the campus directory.'],
  Colleges: ['Colleges', 'Organize colleges by campus and review their academic programs.'],
  Programs: ['Programs', 'Find and manage the academic programs offered by each college.'],
  'Academic terms': ['Academic terms', 'Manage semester dates and choose the active term for the university.'],
  Assessments: ['Assessments', 'Organize assessments and manage their questionnaires.'],
  Reports: ['Survey reports', 'Filter and export submitted survey responses.'],
  Settings: ['Settings', 'Update the app name, subtitle, and logo.'],
}

const pagePaths: Record<string, string> = {
  Overview: '/', Admins: '/admins', Campuses: '/campuses',
  Colleges: '/colleges', Programs: '/programs', 'Academic terms': '/academic-terms',
  Assessments: '/assessments', Reports: '/reports', Settings: '/settings',
}
const slug = (label: string) => label.toLowerCase().replaceAll(' ', '-')

function App() {
  const url = useViewUrl()
  const publicLink = /^\/survey\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i.exec(url.pathname)
  const settings = useBranding()
  if (/^\/set-password\/?$/.test(url.pathname)) return <SetPassword/>
  if (publicLink) return <PublicSurvey key={publicLink[1]} surveyId={publicLink[1]} branding={settings.branding}/>
  return <DashboardAuth branding={settings.branding}>{access => <Dashboard key={access.userId} access={access} settings={settings}/>}</DashboardAuth>
}

function Dashboard({ access, settings }: { access: DashboardAccess; settings: ReturnType<typeof useBranding> }) {
  const branding: Branding = settings.branding
  const globalAdmin = access.role === 'super_admin'
  const url = useViewUrl()
  const path = url.pathname.replace(/\/$/, '') || '/'
  const legacyPage = path === '/questionnaires' ? 'Assessments' : path === '/colleges-programs'
    ? ([...url.searchParams.keys()].some(key => key.startsWith('programs.')) ? 'Programs' : 'Colleges')
    : undefined
  const page = legacyPage ?? Object.keys(pagePaths).find(label => pagePaths[label] === path) ?? 'Overview'
  const [selectedTermId, setSelectedTermId] = useState('')
  const selectedTerm = access.terms.find(term => term.id === selectedTermId)
    ?? access.terms.find(term => term.is_active)
  const submissions = useSubmissionOverview(page === 'Overview' ? selectedTerm?.id : undefined)
  const respondingPrograms = submissions.summary?.programs ?? []
  const respondingCampuses = new Set(respondingPrograms.map(row => row.campus))
  const respondingColleges = new Set(respondingPrograms.map(row => JSON.stringify([row.campus, row.college])))
  const directoryCampuses = access.campuses.filter(campus => respondingCampuses.has(campus.name))
  const setPage = (label: string) => {
    setModal('')
    setMobileOpen(false)
    navigateView(pagePaths[label])
  }
  const [campuses, setCampuses] = useState<Campus[]>(() => access.campuses.map((campus, index) => ({ ...campus, id: index + 1, colleges: 0, students: 0 })))
  const [colleges, setColleges] = useState<College[]>(() => access.colleges.map((college, index) => ({ ...college, id: index + 1, campus: access.campuses.find(c => c.id === college.campus_id)?.name ?? '', programs: college.programs.map(p => p.name) })))
  const [admins, setAdmins] = useState<Admin[]>(() => access.administrators.map((admin, index) => ({ id: index + 1, name: admin.full_name, email: admin.email, role: adminRoles[admin.role as keyof typeof adminRoles] ?? admin.role, campus: access.campuses.find(c => c.id === admin.campus_id)?.name ?? 'All campuses', status: admin.status })))
  const [years, setYears] = useState<Year[]>(() => access.terms.map((term, index) => ({ id: index + 1, label: term.academic_year.replace('–', '-'), semester: term.semester, starts: term.starts_on ?? "", ends: term.ends_on ?? "", active: term.is_active })))
  const query = url.searchParams.get('q') ?? ''
  const setQuery = (value: string) => updateViewParams({ q: value || null, "campuses.page": null, "admins.page": null, "colleges.page": null, "programs.page": null, "years.page": null }, true)
  const [editId, setEditId] = useState<number | null>(null)
  const [modal, setModal] = useState('')
  const [notice, setNotice] = useState('')
  const [savingAdmin, setSavingAdmin] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [form, setForm] = useState<Record<string, string>>({})
  const activeYear = years.find((year) => year.active)
  const edit = (kind: string, item: {id:number} & Record<string, unknown>) => { setModal(kind); setEditId(item.id); setForm(Object.fromEntries(Object.entries(item).map(([k,v])=>[k,Array.isArray(v)?v.join(', '):String(v ?? '')]))) }
  const remove = (kind: string, id: number) => { if (!window.confirm(`Delete this ${kind.toLowerCase()}?`)) return; if (kind === 'Campus') {
      const campus = campuses.find(c => c.id === id)
      if (campus && (colleges.some(c => c.campus === campus.name) || admins.some(a => a.campus === campus.name))) {
        setNotice('Reassign this campus’s colleges and administrators before deleting it')
        return
      }
    }
    if(kind==='Campus')setCampuses(campuses.filter(x=>x.id!==id)); if(kind==='College')setColleges(colleges.filter(x=>x.id!==id)); if(kind==='Academic term'&&years.find(x=>x.id===id)?.active){setNotice('Set another term active before deleting this one');return} if(kind==='Academic term')setYears(years.filter(x=>x.id!==id)) }
  const actions = (kind: string, item: { id: number } & Record<string, unknown>, disableDelete = false) => globalAdmin ? <div className="flex gap-2">
    <button className="outline-button" onClick={() => edit(kind, item)}><Pencil size={13}/> Edit</button>
    <button className="outline-button disabled:opacity-40" disabled={disableDelete} onClick={() => remove(kind, item.id)}><Trash2 size={13}/> Delete</button>
  </div> : null
  const collegeGroups = useMemo(() => {
    const groups = new Map<string, College[]>()
    for (const college of colleges) {
      const key = JSON.stringify([college.name.trim().toLowerCase(), college.code.trim().toLowerCase()])
      groups.set(key, [...(groups.get(key) ?? []), college])
    }
    return [...groups.values()].map(members => ({
      id: members[0].id, name: members[0].name, code: members[0].code, members,
      campusNames: members.map(member => member.campus).sort(),
      programCount: members.reduce((total, member) => total + member.programs.length, 0),
    }))
  }, [colleges])
  const selectedCampusIds = new Set((form.campusIds ?? '').split(',').filter(Boolean))
  const saveAdministrator = async () => {
    if (!supabase || !globalAdmin || savingAdmin) return
    const name = form.name?.trim()
    const email = form.email?.trim()
    const role = Object.keys(adminRoles).find(key => adminRoles[key as keyof typeof adminRoles] === (form.role || adminRoles.campus_admin))
    const campusId = access.campuses.find(campus => campus.name === form.campus)?.id
    if (!name || !email || !role || (role !== 'super_admin' && !campusId)) {
      setNotice('Enter the administrator name and email, then select a campus for any campus-level role.')
      return
    }
    setSavingAdmin(true)
    setNotice('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        setNotice('Your session has expired. Sign out and sign back in before adding an administrator.')
        return
      }
      const { data, error } = await supabase.functions.invoke('smooth-function', {
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: { name, email, role, campusId },
      })
      if (error) {
        if (error instanceof FunctionsHttpError || error instanceof FunctionsRelayError) {
          const response = error.context as Response
          const details = await response.json().catch(() => null)
          if (response.status === 404) {
            setNotice('Supabase could not find smooth-function. Deploy the administrator function with that exact name in the project configured by VITE_SUPABASE_URL.')
          } else if (response.status === 401) {
            setNotice('Supabase rejected the session (401). Sign out and sign back in, then check the function’s Invocations log if the error persists.')
          } else {
            setNotice(details?.error || details?.message || `Administrator provisioning failed (HTTP ${response.status}). Check the function’s Logs in Supabase.`)
          }
        } else {
          setNotice('The browser could not reach smooth-function. Check the /functions/v1/smooth-function request in the browser Network tab and the function’s Invocations log in Supabase.')
        }
        return
      }
      const admin = data?.administrator
      if (!admin) {
        setNotice('smooth-function responded without an administrator record. Check that it contains the administrator provisioning code.')
        return
      }
      setAdmins(current => [...current, {
        id: Math.max(0, ...current.map(item => item.id)) + 1,
        name: admin.full_name,
        email: admin.email,
        role: adminRoles[admin.role as keyof typeof adminRoles],
        campus: access.campuses.find(campus => campus.id === admin.campus_id)?.name ?? 'All campuses',
        status: admin.status,
      }])
      setModal('')
      setForm({})
      setNotice(data.invited ? 'Administrator saved and invitation emailed.' : 'Administrator saved and linked to the existing Auth account.')
    } catch {
      setNotice('Could not save the administrator. Please retry.')
    } finally {
      setSavingAdmin(false)
    }
  }
  const save = () => {
    if (modal === 'Admin') { void saveAdministrator(); return }
    if (modal === 'Program') {
      const name = form.name?.trim()
      const collegeId = Number(form.collegeId || colleges[0]?.id)
      const college = colleges.find(c => c.id === collegeId)
      const index = Number(form.index)
      if (!name || !college) return
      if (college.programs.some((value, i) => value.toLowerCase() === name.toLowerCase() && !(editId === collegeId && i === index))) {
        setNotice('A program with this name already exists in this college')
        return
      }
      setColleges(colleges.map(c => {
        const programs = c.id === editId ? c.programs.filter((_, i) => i !== index) : c.programs
        return { ...c, programs: c.id === collegeId ? [...programs, name] : programs }
      }))
    }
    if (!(modal === 'Academic term' ? form.label : form.name)?.trim()) return
    const id=editId ?? Date.now()
    if (modal === 'Campus' && form.name?.trim()) { const item={ id, name:form.name.trim(), code:(form.code||form.name.slice(0,3)).toUpperCase(), location:form.location||'Location not set', colleges:0, students:campuses.find(c => c.id === id)?.students ?? 0 };
      const previous = campuses.find(c => c.id === id)
      if (campuses.some(c => c.id !== id && (c.name.toLowerCase() === item.name.toLowerCase() || c.code === item.code))) { setNotice('Campus name and code must be unique'); return }
      if (previous && previous.name !== item.name) {
        setColleges(colleges.map(c => c.campus === previous.name ? { ...c, campus: item.name } : c))
        setAdmins(admins.map(a => a.campus === previous.name ? { ...a, campus: item.name } : a))
      }
      setCampuses(editId?campuses.map(x=>x.id===id?{...x,...item}:x):[...campuses,item]) }
    if (modal === 'College' && form.name?.trim()) {
      const name = form.name.trim()
      const code = (form.code ?? "").trim().toUpperCase()
      const selected = campuses.filter(campus => selectedCampusIds.has(String(campus.id)))
      const current = collegeGroups.find(group => group.id === editId)?.members ?? []
      const memberIds = new Set(current.map(member => member.id))
      const selectedNames = new Set(selected.map(campus => campus.name))
      if (!selected.length) {
        setNotice('Select at least one campus for this college')
        return
      }
      if (current.some(member => member.programs.length && !selectedNames.has(member.campus))) {
        setNotice('Move or remove the programs at a campus before removing that campus from the college')
        return
      }
      if (colleges.some(college => !memberIds.has(college.id) &&
        (college.name.toLowerCase() === name.toLowerCase() && college.code.toUpperCase() === code ||
          selectedNames.has(college.campus) && (college.name.toLowerCase() === name.toLowerCase() || college.code.toUpperCase() === code)))) {
        setNotice('A matching college already exists. Edit that college to add campuses.')
        return
      }
      const nextId = Math.max(Date.now(), ...colleges.map(college => college.id + 1))
      const assignments = selected.map((campus, index) => {
        const existing = current.find(member => member.campus === campus.name)
        return { id: existing?.id ?? nextId + index, name, code, campus: campus.name, programs: existing?.programs ?? [] }
      })
      setColleges([...colleges.filter(college => !memberIds.has(college.id)), ...assignments])
    }

    if (modal === 'Academic term') {
      const label = form.label.trim().replace(/–/g, '-')
      const [startYear, endYear] = label.split('-').map(Number)
      const semester = (form.semester || 'S1') as Semester
      if (!/^\d{4}-\d{4}$/.test(label) || endYear !== startYear + 1) {
        setNotice('Enter consecutive years, for example 2026-2027')
        return
      }
      const outsideYear = [form.starts, form.ends].some(date => date && (date < label.slice(0, 4) + '-01-01' || date > label.slice(5) + '-12-31'))
      if (outsideYear || (form.starts && form.ends && form.starts >= form.ends)) {
        setNotice('Enter an end date after the start date, within the academic year')
        return
      }
      if (years.some(term => term.id !== id && term.label === label && term.semester === semester)) {
        setNotice('This academic term already exists')
        return
      }
      const item: Year = { id, label, semester, starts: form.starts ?? "", ends: form.ends ?? "", active: years.some(term => term.id === id && term.active) }
      setYears(editId ? years.map(term => term.id === id ? item : term) : [...years, item])
    }
    setNotice(`${modal} ${editId?'updated':'saved'}`); setModal(''); setEditId(null); setForm({}); window.setTimeout(() => setNotice(''), 2600)
  }
  const activateYear = (id: number) => { setYears(years.map((year) => ({ ...year, active: year.id === id }))); const chosen = years.find((year) => year.id === id); setNotice(`${chosen ? termCode(chosen.label, chosen.semester) : ""} is now the active academic term`); window.setTimeout(() => setNotice(''), 3200) }
  const surveyPage = page === 'Assessments' || page === 'Reports' || page === 'Settings'
  const [pageTitle, pageDescription] = heading[page]
  useEffect(() => {
    document.title = `${pageTitle} | ${branding.app_name}`
  }, [pageTitle, branding.app_name])
  return <div className="app-shell">
    {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="flex items-center gap-2 px-1">
        <a className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-slate-900" href="/" onClick={event => { if (!(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) { event.preventDefault(); setPage('Overview') } }}>
          <AppLogo url={branding.logo_url}/>
          <span className="min-w-0">
            <span className="block truncate font-bold" title={branding.app_name}>{branding.app_name}</span>
            {branding.app_subtitle && <span className="block truncate text-xs text-slate-600" title={branding.app_subtitle}>{branding.app_subtitle}</span>}
          </span>
        </a>
        <button className="icon-button sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18}/></button>
      </div>
      <nav className="sidebar-nav" aria-label="Dashboard navigation">
        {sections.filter(group => globalAdmin || group.title !== 'Configuration').map(group => <section className="nav-group" key={group.title}>
          <p className="nav-heading">{group.title}</p>
          {group.links.map(({ label, icon: Icon }) => <button key={label} className={`nav-link ${page === label ? 'nav-active' : ''}`} aria-current={page === label ? 'page' : undefined} onClick={() => setPage(label)}>
            <Icon size={17} aria-hidden="true"/><span>{heading[label][0]}</span>
          </button>)}
        </section>)}
      </nav>
      <div className="sidebar-bottom"><div className="usage-card academic-current"><div className="usage-top"><span>Active academic term</span>{activeYear && <span className="status status-paid"><i/> Active</span>}</div><strong>{(activeYear && termCode(activeYear.label, activeYear.semester)) || 'Not configured'}</strong><p>University-wide calendar</p><button onClick={() => setPage('Academic terms')}>Manage academic terms</button></div><button className="profile" aria-label="Sign out" onClick={() => { void supabase!.auth.signOut() }}><span className="profile-avatar">{access.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("")}</span><span className="profile-copy"><b>{access.name}</b><small>{access.campusId ? access.campuses[0]?.name : "All campuses"}</small></span><LogOut size={17} aria-hidden="true"/></button></div>
    </aside>
    <main className="main-area">
      <header className="topbar">
        <div className="topbar-left">
          <button aria-label="Open navigation" aria-expanded={mobileOpen} className="icon-button menu-toggle" onClick={() => setMobileOpen(true)}><Menu size={20}/></button>
          <div className="breadcrumbs"><span>{branding.app_name}</span><span className="crumb-slash" aria-hidden="true">/</span><b>{pageTitle}</b></div>
        </div>
        {page === 'Overview' ? <label className="dashboard-term-select">
          <span>Academic term</span>
          <select value={selectedTerm?.id ?? ''} onChange={event => setSelectedTermId(event.target.value)}>
            {!selectedTerm && <option value="" disabled>Select a term</option>}
            {access.terms.map(term => <option key={term.id} value={term.id}>{term.code}{term.is_active ? ' (current)' : ''}</option>)}
          </select>
        </label> : <span className="dashboard-scope">{access.campusId ? access.campuses[0]?.name : 'All campuses'}</span>}
      </header>
      <div className="page-content"><div className="page-heading"><div><h1>{pageTitle}</h1><p>{pageDescription}</p></div>{globalAdmin && !surveyPage && page !== 'Overview' && page !== 'Academic terms' && <button className="primary-button" disabled={page === 'Programs' && !colleges.length} onClick={() => { setEditId(null); setForm({}); setModal(page === 'Admins' ? 'Admin' : page === 'Campuses' ? 'Campus' : page === 'Programs' ? 'Program' : 'College') }}><Plus size={16}/> Add {page === 'Admins' ? 'administrator' : page === 'Campuses' ? 'campus' : page === 'Programs' ? 'program' : 'college'}</button>}</div>
      {page === 'Overview' && <><section className="stats-grid">
        {[
          { label: 'Responses submitted', count: submissions.summary?.total, icon: ClipboardList },
          { label: 'Campuses with responses', count: respondingCampuses.size, icon: Building2 },
          { label: 'Colleges with responses', count: respondingColleges.size, icon: GraduationCap },
          { label: 'Programs with responses', count: respondingPrograms.length, icon: BookOpen },
        ].map(({ label, count, icon: Icon }) => <article className="stat-card" key={label}>
          <div className="stat-label">{label}<span className="stat-icon green-icon"><Icon size={16} aria-hidden="true"/></span></div>
          <div className="stat-value">{submissions.summary ? count?.toLocaleString() : '\u2014'}</div>
        </article>)}
      </section>
      {selectedTerm ? <ProgramSubmissions key={selectedTerm.id} {...submissions} access={access}/> : <p className="panel">Select an academic term to view dashboard data.</p>}
      <section className="campus-directory" aria-labelledby="campus-directory-title">
        <div className="campus-directory-heading">
          <h2 id="campus-directory-title">Campus directory</h2>
          <button className="outline-button" onClick={() => setPage('Campuses')}>View campus directory <ArrowRight size={16} aria-hidden="true"/></button>
        </div>
        {directoryCampuses.length ? <div className="campus-grid">
          {directoryCampuses.slice(0, 3).map(campus => {
            const collegeCount = new Set(respondingPrograms.filter(row => row.campus === campus.name).map(row => row.college)).size
            return <article className="panel campus-card" key={campus.id}>
              <span className="campus-mark"><Building2 size={22} aria-hidden="true"/></span>
              <h3>{campus.name}</h3>
              <p className="campus-location"><MapPin size={16} aria-hidden="true"/><span>{campus.location}</span></p>
              <div className="campus-meta">
                <span><strong>{collegeCount}</strong> {collegeCount === 1 ? 'college' : 'colleges'}</span>
              </div>
            </article>
          })}
        </div> : submissions.summary && <div className="panel empty-state">No campus responses to display for this term.</div>}
      </section></>}
      {page === 'Campuses' && <DataTable query={query} setQuery={setQuery} key="campuses" table="campuses" rows={campuses} columns={[['Campus', c => c.name], ['Location', c => c.location], ['Code', c => c.code], ['Colleges', c => colleges.filter(x => x.campus === c.name).length], ['Students', c => c.students]]} filters={['Location']} actions={c => actions('Campus', c)} />}
      {page === 'Admins' && <DataTable query={query} setQuery={setQuery} key="admins" table="admins" rows={admins} columns={[['Administrator', a => a.name], ['Email', a => a.email], ['Role', a => a.role], ['Campus access', a => a.campus], ['Status', a => a.status]]} filters={['Role', 'Campus access', 'Status']} />}
      {page === 'Colleges' && <DataTable query={query} setQuery={setQuery} key="colleges" table="colleges" rows={collegeGroups}
        columns={[['College', group => group.name], ['Code', group => group.code], ['Campus', group => group.campusNames.join(', '), undefined, group => group.campusNames], ['Programs', group => group.programCount]]}
        filters={['Campus']} actions={group => globalAdmin ? <div className="flex gap-2">
          <button className="outline-button" onClick={() => {
            setEditId(group.id)
            setForm({ name: group.name, code: group.code, campusIds: campuses.filter(campus => group.campusNames.includes(campus.name)).map(campus => campus.id).join(',') })
            setModal('College')
          }}><Pencil size={16}/> Edit</button>
          <button className="outline-button" onClick={() => {
            if (group.programCount) { setNotice('Move or remove this college’s programs before deleting it'); return }
            if (!window.confirm(`Delete ${group.name} from all assigned campuses?`)) return
            const ids = new Set(group.members.map(member => member.id))
            setColleges(colleges.filter(college => !ids.has(college.id)))
            setNotice('College deleted')
          }}><Trash2 size={16}/> Delete</button>
        </div> : null} />}
      {page === 'Programs' && <>
        {!colleges.length && globalAdmin && <p className="mb-3 text-slate-600">Add a college before creating a program. <button className="outline-button" onClick={() => setPage('Colleges')}>Go to Colleges</button></p>}
        <DataTable query={query} setQuery={setQuery} key="programs" table="programs" rows={colleges.flatMap(c => c.programs.map((name, index) => ({ id: `${c.id}-${index}`, name, college: c, index })))} columns={[['Program', p => p.name], ['College', p => p.college.name], ['Campus', p => p.college.campus]]} filters={['College', 'Campus']} actions={p => globalAdmin ? <div className="flex gap-2">
          <button className="outline-button" onClick={() => { setEditId(p.college.id); setForm({ name: p.name, index: String(p.index), collegeId: String(p.college.id) }); setModal('Program') }}><Pencil size={13}/> Edit</button>
          <button className="outline-button" onClick={() => { if (window.confirm(`Delete ${p.name}?`)) setColleges(colleges.map(c => c.id === p.college.id ? { ...c, programs: c.programs.filter((_, i) => i !== p.index) } : c)) }}><Trash2 size={13}/> Delete</button>
        </div> : null} />
      </>}
      {page === 'Academic terms' && <>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="m-0">Active academic term: <strong>{(activeYear && termCode(activeYear.label, activeYear.semester)) ?? 'Not set'}</strong></p>
          <button className="primary-button" onClick={() => { setEditId(null); setForm({}); setModal('Academic term') }}><Plus size={16}/> Add academic term</button>
        </div>
        <DataTable query={query} setQuery={setQuery} key="years" table="years" rows={years} columns={[['Code', y => termCode(y.label, y.semester)], ['Academic year', y => y.label], ['Semester', y => semesters[y.semester]], ['Starts', y => y.starts || '—', y => Date.parse(y.starts)], ['Ends', y => y.ends || '—', y => Date.parse(y.ends)], ['Status', y => y.active ? 'Active' : 'Inactive']]} filters={['Academic year', 'Semester', 'Status']} actions={y => <div className="flex gap-2">{globalAdmin && !y.active && <button className="outline-button whitespace-nowrap" onClick={() => activateYear(y.id)}>Set as active</button>}{actions('Academic term', y, y.active)}</div>} />
      </>}
      {page === 'Settings' && (globalAdmin
        ? <AppSettings branding={branding} onSave={settings.setBranding} error={settings.error} loading={settings.loading}/>
        : <p role="alert">Only Super Admins can change app settings.</p>)}
      <Surveys access={access} page={page} years={years.map(term => term.label)} currentYear={activeYear?.label} campuses={campuses.map(c => c.name)} colleges={colleges} />
      <footer><span>{branding.app_name}</span><span>Academic term: <b>{(activeYear && termCode(activeYear.label, activeYear.semester)) || 'Not set'}</b></span></footer></div>
    </main>
    {modal && <div className="modal-backdrop" onMouseDown={(e) => { if (!savingAdmin && e.target === e.currentTarget) setModal('') }}><form className="modal-card" onSubmit={(e) => { e.preventDefault(); save() }}><div className="modal-heading"><div><h2>{editId ? "Edit" : "Add"} {modal.toLowerCase()}</h2><p>{editId ? 'Update the record details.' : 'Complete the required fields.'}</p></div><button type="button" className="icon-button" aria-label="Close" disabled={savingAdmin} onClick={() => setModal('')}><X size={18}/></button></div>{modal === 'Program' && <>
      <Field label="Program name" value={form.name || ''} set={name => setForm({ ...form, name })} placeholder="Program name" />
      <label className="form-field"><span>College</span><FormSelect required value={form.collegeId || colleges[0]?.id || ''} onValueChange={value => setForm({ ...form, collegeId: value })}>{colleges.map(c => <option key={c.id} value={c.id}>{c.name} ({c.campus})</option>)}</FormSelect></label>
    </>}{modal === 'Campus' && <><Field label="Campus name" value={form.name || ''} set={(v) => setForm({ ...form, name: v })} placeholder="e.g. Gumaca Campus"/><Field label="Campus code" value={form.code || ''} set={(v) => setForm({ ...form, code: v })} placeholder="e.g. GUM"/><Field label="Location" value={form.location || ''} set={(v) => setForm({ ...form, location: v })} placeholder="City or municipality"/></>}{modal === 'College' && <><Field label="College name" value={form.name || ''} set={(v) => setForm({ ...form, name: v })} placeholder="College of ..."/><Field label="College code" value={form.code || ''} set={(v) => setForm({ ...form, code: v })} placeholder="e.g. CICS"/><fieldset className="mt-4 rounded-md border border-slate-200 p-3">
      <legend className="form-section-title px-1">Campuses <span className="text-red-700" aria-hidden="true">*</span></legend>
      <p className="mb-2 text-sm text-slate-600">Select all campuses where this college operates.</p>
      {campuses.length ? <div className="grid gap-2 sm:grid-cols-2">{campuses.map(campus => <label key={campus.id} className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 p-2">
        <input type="checkbox" checked={selectedCampusIds.has(String(campus.id))} onChange={e => {
          const campusId = String(campus.id)
          const checked = e.target.checked
          setForm(current => {
            const next = new Set((current.campusIds ?? '').split(',').filter(Boolean))
            if (checked) next.add(campusId)
            else next.delete(campusId)
            return { ...current, campusIds: [...next].join(',') }
          })
        }}/>{campus.name}
      </label>)}</div> : <p className="text-sm text-slate-600">Add a campus before assigning one to this college.</p>}
    </fieldset></>}{modal === 'Admin' && <><Field label="Full name" value={form.name || ''} set={(v) => setForm({ ...form, name: v })} placeholder="Administrator name"/><Field label="Email address" value={form.email || ''} set={(v) => setForm({ ...form, email: v })} placeholder="name@university.edu" type="email"/><label className="form-field"><span>Role</span><FormSelect className="w-full" value={form.role || 'Campus administrator'} onValueChange={value => setForm({ ...form, role: value })}><option>Campus administrator</option><option>Registrar</option><option>Admissions officer</option><option>Super administrator</option></FormSelect></label><p className="text-sm text-slate-600">Existing accounts are linked by email. New accounts receive an invitation.</p>{form.role !== adminRoles.super_admin && <label className="form-field"><span>Campus access</span><FormSelect required className="w-full" value={form.campus || ""} onValueChange={value => setForm({ ...form, campus: value })}><option value="" disabled>Select a campus</option>{access.campuses.map(c => <option key={c.id}>{c.name}</option>)}</FormSelect></label>}</>}{modal === 'Academic term' && <><Field label="Academic year" value={form.label || ''} set={(v) => setForm({ ...form, label: v })} placeholder="e.g. 2026-2027"/>
      <label className="form-field"><span>Semester</span><FormSelect value={form.semester || 'S1'} onValueChange={value => setForm({ ...form, semester: value })}>{Object.entries(semesters).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</FormSelect></label>
      {/^\d{4}[-–]\d{4}$/.test(form.label?.trim() || '') && <p className="mt-2">Term code: <strong>{termCode(form.label.trim().replace('–', '-'), (form.semester || 'S1') as Semester)}</strong></p>}
      <Field label="Starts (optional)" value={form.starts || ''} set={(v) => setForm({ ...form, starts: v })} type="date" placeholder=""/><Field label="Ends (optional)" value={form.ends || ''} set={(v) => setForm({ ...form, ends: v })} type="date" placeholder=""/></>}<div className="modal-actions"><button type="button" className="outline-button" disabled={savingAdmin} onClick={() => setModal('')}>Cancel</button><button className="primary-button" type="submit" disabled={savingAdmin}>{savingAdmin ? "Saving..." : modal === "Admin" ? "Add administrator" : `Save ${modal.toLowerCase()}`}</button></div></form></div>}
    <Feedback message={notice} kind={/saved|updated|deleted|is now/.test(notice) ? "success" : "warning"} floating onClose={() => setNotice("")}/>
  </div>
}
function Field({ label, value, set, placeholder, type = 'text' }: { label: string; value: string; set: (value: string) => void; placeholder: string; type?: string }) { return <label className="form-field"><span>{label}</span>{type === "date" ? <DatePicker value={value} onValueChange={set} /> : <input required={!label.startsWith("Programs")} value={value} onChange={(e) => set(e.target.value)} placeholder={placeholder} type={type}/>}</label> }
type Column<T> = [label: string, value: (row: T) => string | number, order?: (row: T) => number, filterValues?: (row: T) => string[]]

function DataTable<T extends { id: string | number }>({ rows, columns, filters, actions, query, setQuery, table }: {
  table: string
  rows: T[]
  columns: Column<T>[]
  filters: string[]
  actions?: (row: T) => ReactNode
  query: string
  setQuery: (value: string) => void
}) {
  const { searchParams } = useViewUrl()
  const sortKey = `${table}.sort`
  const directionKey = `${table}.direction`
  const filterKey = (label: string) => `${table}.${slug(label)}`
  const sort = {
    column: Math.max(0, columns.findIndex(([label]) => slug(label) === searchParams.get(sortKey))),
    descending: searchParams.get(directionKey) === 'desc',
  }
  const selected = Object.fromEntries(filters.map(label => [label, searchParams.get(filterKey(label)) ?? '']))
  const matches = rows.filter(row =>
    columns.some(([, value]) => String(value(row)).toLowerCase().includes(query.trim().toLowerCase())) &&
    columns.every(([label, value, , filterValues]) => !selected[label] || (filterValues?.(row) ?? [String(value(row))]).includes(selected[label]))
  )
  const [, value, order] = columns[sort.column]
  matches.sort((a, b) => {
    const first = order?.(a) ?? value(a)
    const second = order?.(b) ?? value(b)
    const comparison = typeof first === 'number' && typeof second === 'number' && Number.isFinite(first) && Number.isFinite(second)
      ? first - second
      : String(value(a)).localeCompare(String(value(b)), undefined, { numeric: true, sensitivity: 'base' })
    return sort.descending ? -comparison : comparison
  })
  const pagination = useTablePage(table, matches)
  return <section>
    <div className="table-filter-grid mb-3">
      <label className="flex h-10 min-w-0 items-center gap-2 rounded-md border border-slate-200 bg-white px-3">
        <Search size={15} aria-hidden="true"/>
        <input className="w-full min-w-0" type="search" aria-label="Search table" placeholder="Search records…" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      {columns.filter(([label]) => filters.includes(label)).map(([label, getValue, , filterValues]) => (
        <FormSelect key={label} className="rounded-md border border-slate-200 bg-white px-2 py-2" aria-label={`Filter by ${label}`} value={selected[label] ?? ''} onValueChange={value => updateViewParams({ [filterKey(label)]: value || null, [table + ".page"]: null })}>
          <option value="">{label}: All</option>
          {[...new Set(rows.flatMap(row => filterValues?.(row) ?? [String(getValue(row))]))].sort().map(option => <option key={option}>{option}</option>)}
        </FormSelect>
      ))}
      <button className="outline-button" onClick={() => { updateViewParams({ q: null, [table + ".page"]: null, ...Object.fromEntries(filters.map(label => [filterKey(label), null])) }) }}>Clear filters</button>
    </div>
    <div className="panel table-scroll management-table">
      <table>
        <thead><tr>{columns.map(([label], index) => <th key={label} scope="col" aria-sort={sort.column === index ? (sort.descending ? 'descending' : 'ascending') : undefined}>
          <button className="inline-flex items-center gap-1 font-semibold" onClick={() => updateViewParams({ [sortKey]: slug(label), [table + ".page"]: null, [directionKey]: sort.column === index && !sort.descending ? 'desc' : null })}>
            {label} {sort.column === index ? <span aria-hidden="true">{sort.descending ? '↓' : '↑'}</span> : <ArrowUpDown size={12} aria-hidden="true"/>}
          </button>
        </th>)}{actions && <th scope="col">Actions</th>}</tr></thead>
        <tbody>{pagination.rows.map(row => <tr key={row.id}>{columns.map(([label, getValue]) => <td key={label}>{getValue(row)}</td>)}{actions && <td>{actions(row)}</td>}</tr>)}
        {!matches.length && <tr><td colSpan={columns.length + Number(Boolean(actions))}>No matching records.</td></tr>}</tbody>
      </table>
    </div>
    {pagination.controls}
  </section>
}

export default App

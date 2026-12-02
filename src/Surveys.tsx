import { visibleSurveyInstructions } from './lib/surveyInstructions'
import { Fragment, useEffect, useState } from 'react'
import { useTablePage } from './components/ui/table-pagination'
import { Feedback } from './components/ui/feedback'
import type { DashboardAccess } from './DashboardAuth'
import { FormSelect, DatePicker } from './components/ui/form-controls'
import { supabase } from './lib/supabase'
import { requiredProfileFields, surveyProfileFields } from './lib/surveyProfile'
import { updateViewParams, useViewUrl } from './lib/viewUrl'
import { RichText, RichTextEditor } from './components/ui/rich-text'
import { Plus, Trash2 } from 'lucide-react'
import { exportReport, profileValue, type ReportSubmission } from './reportExport'

type Option = { id: string; label: string; score: string }
type Question = { id: string; prompt: string; required: boolean; options: Option[] }
type Survey = { id: string; title: string; campusId?: string | null; assessmentId?: string | null; publicEnabled?: boolean; intro?: string; instructions?: string; fields?: string[]; questions: Question[] }
type Assessment = { id: string; title: string; campus_id: string | null; academic_term_id: string; description: string; welcome_message: string }
type College = { id: number; name: string; campus: string; programs: string[] }
type Props = { access: DashboardAccess; page: string; years: string[]; currentYear?: string; campuses: string[]; colleges: College[] }
const id = () => crypto.randomUUID()
const option = (score = 0): Option => ({ id: id(), label: String(score), score: String(score) })
const question = (): Question => ({ id: id(), prompt: '', required: true, options: [0, 1, 2, 3].map(option) })

const profileFields = [...requiredProfileFields, 'Contact number', 'Home address']
type Submission = ReportSubmission

function Select({ label, value, choices, onChange, empty, required = false }: {
  label: string; value: string; choices: string[]; onChange: (value: string) => void
  empty: string; required?: boolean
}) {
  return <label className="form-field"><span>{label}</span>
    <FormSelect value={value} onValueChange={onChange} required={required}>
      <option value="">{empty}</option>
      {[...new Set(choices)].map(choice => <option key={choice}>{choice}</option>)}
    </FormSelect>
  </label>
}

const emptyGroup = { year: '', campus: '', college: '', program: '', level: '' }

export function Surveys(props: Props) {
  return ['Assessments', 'Reports'].includes(props.page) ? <SurveyWorkspace {...props} /> : null
}

function SurveyWorkspace({ access, page, years, currentYear, campuses, colleges }: Props) {
  const [surveys, setSurveys] = useState<Survey[]>([])
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const owner = access.userId
  const [assessments, setAssessments] = useState<Assessment[]>([])
  const [assessmentDraft, setAssessmentDraft] = useState<Assessment | null>(null)
  const [assessmentId, setAssessmentId] = useState('')
  const assessment = assessments.find(item => item.id === assessmentId)
  const [ready, setReady] = useState(false)
  const [step, setStep] = useState(1)
  const [profile, setProfile] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const responses = submissions.flatMap(row => row.answers)

  useEffect(() => {
    setReady(false)
    setDraft(null)
    setTaking(null)
    setProfile({})
    setSurveys([])
    setSubmissions([])
    if (!owner || !supabase) return
    let live = true
    Promise.all([
      supabase.from('survey_questionnaires').select('definition,campus_id,assessment_id,public_enabled'),
      supabase.from('survey_submissions').select('id, profile, answers').order('created_at', { ascending: false }),
      supabase.from('assessments').select('*').order('title'),
    ]).then(([definitions, records, parents]) => {
      if (!live) return
      if (definitions.error || records.error || parents.error) {
        const error = definitions.error ?? records.error ?? parents.error
        if (error && /public_enabled/.test(error.message) && ['42703', 'PGRST204'].includes(error.code)) {
          setMessage('Public survey links are not set up in this Supabase project. Apply migration 202612010007_public_survey_links.sql, then reload this page.')
        } else {
          setMessage(error?.message ?? 'Could not load survey data.')
        }
        return
      }
      setSurveys(definitions.data.map(row => ({ ...(row.definition as Survey), campusId: row.campus_id, assessmentId: row.assessment_id, publicEnabled: row.public_enabled })))
      setSubmissions(records.data as Submission[])
      setAssessments(parents.data as Assessment[])
      setReady(true)
      setMessage('')
    })
    return () => { live = false }
  }, [owner])
  const [draft, setDraft] = useState<Survey | null>(null)
  const [expandedQuestionnaire, setExpandedQuestionnaire] = useState<string | null>(null)
  const [taking, setTaking] = useState<Survey | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [group, setGroup] = useState(emptyGroup)
  const { searchParams } = useViewUrl()
  const filters = {
    year: searchParams.get('year') ?? '@current',
    survey: searchParams.get('survey') ?? '',
    campus: searchParams.get('campus') ?? '',
    college: searchParams.get('college') ?? '',
    program: searchParams.get('program') ?? '',
    level: searchParams.get('level') ?? '',
  }
  const setFilters = (next: typeof filters) => updateViewParams({
    year: next.year === '@current' ? null : next.year,
    survey: next.survey || null,
    campus: next.campus || null,
    college: next.college || null,
    program: next.program || null,
    level: next.level || null,
    'reports.page': null,
  })
  const [message, setMessage] = useState('')
  const [exporting, setExporting] = useState(false)
  const [openResponse, setOpenResponse] = useState<string | null>(null)

  const updateQuestion = (next: Question) => {
    if (draft) setDraft({ ...draft, questions: draft.questions.map(item => item.id === next.id ? next : item) })
  }
  const year = filters.year === '@current' ? currentYear ?? '' : filters.year
  const matching = responses.filter(row =>
    (!year || row.year === year) && (!filters.survey || row.survey === filters.survey) &&
    (['campus', 'college', 'program', 'level'] as const).every(key => !filters[key] || row[key] === filters[key])
  )
  const matchingIds = new Set(matching.map(row => row.response))
  const filteredSubmissions = submissions.filter(item => matchingIds.has(item.id))
  const reportPage = useTablePage('reports', filteredSubmissions)
  const assessmentSearch = searchParams.get('assessment-search') ?? ''
  const termFilter = searchParams.get('assessment-term') ?? ''
  const questionnaireSearch = searchParams.get('questionnaire-search') ?? ''
  const assessmentPage = useTablePage('assessments', assessments.filter(item =>
    item.title.toLowerCase().includes(assessmentSearch.trim().toLowerCase()) && (!termFilter || item.academic_term_id === termFilter)
  ))
  const surveyPage = useTablePage('questionnaires', surveys.filter(item =>
    (item.assessmentId ?? '') === assessmentId && item.title.toLowerCase().includes(questionnaireSearch.trim().toLowerCase())
  ))
  if (!supabase) return <p>Configure Supabase to manage questionnaires and responses.</p>
  if (!ready) return message
    ? <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-950">{message}</div>
    : <p role="status">Loading survey records…</p>

  const reportChoices = (key: 'campus' | 'college' | 'program' | 'level') => responses
    .filter(row => (!year || row.year === year) &&
      (key === 'campus' || !filters.campus || row.campus === filters.campus) &&
      ((key !== 'program' && key !== 'level') || !filters.college || row.college === filters.college) &&
      (key !== 'level' || !filters.program || row.program === filters.program))
    .map(row => row[key]).sort()

  return <div className="space-y-4">
    <Feedback message={message} kind={/^(Assessment saved|Survey link (copied|opened|closed)|Questionnaire (saved|deleted)|Response recorded|Report exported)\.$/.test(message) ? "success" : /^(Enter|Review|Select)/.test(message) ? "warning" : "error"} floating onClose={() => setMessage("")}/>
    {page === 'Reports' && <>
      <section className="panel">
        <h2 className="form-title">Report filters</h2>
        <div className="table-filter-grid">
          <label className="form-field"><span>Academic year</span>
            <FormSelect value={filters.year} onValueChange={value => setFilters({ ...emptyGroup, survey: filters.survey, year: value })}>
              <option value="@current">{currentYear ? `Current year (${currentYear})` : 'All years (no active term)'}</option>
              <option value="">All years</option>
              {[...new Set([...years, ...responses.map(row => row.year)])].sort().reverse().map(item => <option key={item}>{item}</option>)}
            </FormSelect>
          </label>
          <Select label="Questionnaire" choices={[...surveys.map(s => s.title), ...responses.map(r => r.survey)]} value={filters.survey} empty="All questionnaires" onChange={survey => setFilters({ ...filters, survey })} />
          <Select label="Campus" choices={reportChoices('campus')} value={filters.campus} empty="All campuses" onChange={campus => setFilters({ ...filters, campus, college: '', program: '', level: '' })} />
          <Select label="College" choices={reportChoices('college')} value={filters.college} empty="All colleges" onChange={college => setFilters({ ...filters, college, program: '', level: '' })} />
          <Select label="Program" choices={reportChoices('program')} value={filters.program} empty="All programs" onChange={program => setFilters({ ...filters, program, level: '' })} />
          <Select label="Year level" choices={reportChoices('level')} value={filters.level} empty="All levels" onChange={level => setFilters({ ...filters, level })} />
        </div>
      </section>
      <section className="panel">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="form-title">Responses</h2><p>{filteredSubmissions.length} submissions · {matching.filter(row => row.answer !== '').length} answers</p></div>
          <div className="space-y-2"><p className="m-0 text-sm text-slate-600">Exports include all {filteredSubmissions.length} matching submissions.</p>
          <div className="flex flex-wrap gap-2">{(['xlsx', 'csv', 'pdf'] as const).map(format =>
            <button key={format} className="outline-button disabled:opacity-40" disabled={!matching.length || exporting} onClick={async () => {
              setExporting(true)
              setMessage('')
              try { await exportReport(format, filteredSubmissions); setMessage('Report exported.') }
              catch { setMessage('The report could not be exported. Try again.') }
              finally { setExporting(false) }
            }}>Export {format.toUpperCase()}</button>
          )}</div></div>
        </div>
        <div className="table-scroll management-table">
          <table>
            <thead><tr>{['Name', 'Program', 'Year level', 'Gender', 'Questionnaire', 'Submitted', 'Actions'].map(label =>
              <th key={label} scope="col">{label}</th>
            )}</tr></thead>
            <tbody>{reportPage.rows.map(item => {
              const first = item.answers[0]
              const expanded = openResponse === item.id
              return <Fragment key={item.id}>
                <tr>
                  <td>{profileValue(item.profile, 'Name') || '—'}</td>
                  <td>{first.program || '—'}</td>
                  <td>{first.level || '—'}</td>
                  <td>{profileValue(item.profile, 'Gender') || '—'}</td>
                  <td>{first.survey}</td>
                  <td>{first.submitted ? new Date(first.submitted).toLocaleString() : '—'}</td>
                  <td><button type="button" className="outline-button" aria-expanded={expanded}
                    aria-controls={expanded ? 'response-' + item.id : undefined}
                    onClick={() => setOpenResponse(expanded ? null : item.id)}>{expanded ? 'Hide answers' : 'View answers'}</button></td>
                </tr>
                {expanded && <tr><td colSpan={7}>
                  <section id={'response-' + item.id} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                    <p className="mb-2">{[first.year, first.campus, first.college].filter(Boolean).join(' · ')}</p>
                    <dl className="my-3 grid gap-2 sm:grid-cols-2">{Object.entries(item.profile).map(([label, value]) => <div key={label}>
                      <dt className="font-semibold">{label}</dt><dd className="break-words">{value}</dd>
                    </div>)}</dl>
                    <AnswerTable submission={item}/>
                  </section>
                </td></tr>}
              </Fragment>
            })}</tbody>
          </table>
        </div>
        {reportPage.controls}
        {!matching.length && <p className="mt-3">No submissions match these filters.</p>}
      </section>
    </>}
    {page === 'Assessments' && <>
      <button className="primary-button" onClick={() => {
        setDraft(null); setTaking(null)
        setAssessmentDraft({ id: id(), title: '', campus_id: access.campusId, academic_term_id: access.terms.find(term => term.is_active)?.id ?? '', description: '', welcome_message: '' })
      }}><Plus size={16}/> Add assessment</button>
      <div className="table-filter-grid">
        <input className="h-10 min-w-0 rounded-md border border-slate-300 bg-white px-3" type="search" aria-label="Search assessments" placeholder="Search assessments…" value={assessmentSearch}
          onChange={e => updateViewParams({ 'assessment-search': e.target.value || null, 'assessments.page': null }, true)}/>
        <FormSelect aria-label="Filter assessments by academic term" value={termFilter}
          onValueChange={value => updateViewParams({ 'assessment-term': value || null, 'assessments.page': null })}>
          <option value="">All academic terms</option>
          {access.terms.map(term => <option key={term.id} value={term.id}>{term.code}</option>)}
        </FormSelect>
      </div>
      <div className="panel table-scroll management-table"><table>
        <thead><tr><th scope="col">Assessment</th><th scope="col">Academic term</th><th scope="col">Campus</th><th scope="col">Actions</th></tr></thead>
        <tbody>{assessmentPage.rows.map(item => <tr key={item.id}>
          <td>{item.title}</td><td>{access.terms.find(term => term.id === item.academic_term_id)?.code ?? '—'}</td>
          <td>{access.campuses.find(campus => campus.id === item.campus_id)?.name ?? 'All campuses'}</td>
          <td><div className="flex gap-2">
            <button className="outline-button" onClick={() => { setAssessmentId(item.id); setAssessmentDraft(null); setDraft(null); setTaking(null) }}>Manage questionnaires</button>
            <button className="outline-button" onClick={() => { setAssessmentDraft(item); setDraft(null); setTaking(null) }}>Edit</button>
          </div></td>
        </tr>)}</tbody>
      </table>{assessmentPage.controls}</div>
      {assessmentDraft && <form key={assessmentDraft.id} className="panel space-y-4" onSubmit={async e => {
        e.preventDefault()
        const { id: assessmentKey, campus_id, ...fields } = assessmentDraft
        if (!fields.title.trim() || !fields.academic_term_id) { setMessage('Enter a title and select an academic term.'); return }
        const saved = { ...assessmentDraft, title: fields.title.trim() }
        const existing = assessments.some(item => item.id === assessmentKey)
        setBusy(true)
        const query = supabase!.from('assessments')
        const { error } = await (existing
          ? query.update({ ...fields, title: saved.title }).eq('id', assessmentKey).select('id').single()
          : query.insert({ ...fields, id: assessmentKey, campus_id, title: saved.title }))
        setBusy(false)
        if (error) { setMessage(error.message); return }
        setAssessments(existing ? assessments.map(item => item.id === saved.id ? saved : item) : [...assessments, saved])
        setAssessmentId(saved.id)
        setAssessmentDraft(null)
        setMessage('Assessment saved.')
      }}>
        <h2 className="form-title">{assessments.some(item => item.id === assessmentDraft.id) ? 'Edit assessment' : 'New assessment'}</h2>
        <label className="form-field"><span>Title</span><input required value={assessmentDraft.title} onChange={e => setAssessmentDraft({ ...assessmentDraft, title: e.target.value })}/></label>
        <label className="form-field"><span>Academic term</span><FormSelect required value={assessmentDraft.academic_term_id} onValueChange={academic_term_id => setAssessmentDraft({ ...assessmentDraft, academic_term_id })}>
          <option value="">Select an academic term</option>
          {access.terms.map(term => <option key={term.id} value={term.id}>{term.code}</option>)}
        </FormSelect></label>
        {!access.campusId && !assessments.some(item => item.id === assessmentDraft.id) && <Select label="Campus" choices={access.campuses.map(campus => campus.name)} empty="All campuses" value={access.campuses.find(campus => campus.id === assessmentDraft.campus_id)?.name ?? ''} onChange={name => setAssessmentDraft({ ...assessmentDraft, campus_id: access.campuses.find(campus => campus.name === name)?.id ?? null })}/>}
        <RichTextEditor label="Description" initial={assessments.find(item => item.id === assessmentDraft.id)?.description ?? ''} onChange={description => setAssessmentDraft(current => current && { ...current, description })}/>
        <RichTextEditor label="Welcome message" initial={assessments.find(item => item.id === assessmentDraft.id)?.welcome_message ?? ''} onChange={welcome_message => setAssessmentDraft(current => current && { ...current, welcome_message })}/>
        <div className="flex gap-2"><button className="primary-button" disabled={busy}>Save assessment</button><button type="button" className="outline-button" onClick={() => setAssessmentDraft(null)}>Cancel</button></div>
      </form>}
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="form-title">{assessment ? assessment.title + ' questionnaires' : 'Unassigned questionnaires'}</h2>
        {assessment && <button className="outline-button" onClick={() => { setAssessmentId(''); setDraft(null); setTaking(null) }}>Show unassigned</button>}
      </div>
      {assessment && <button className="primary-button" onClick={() => { setMessage(''); setTaking(null); setDraft({ id: id(), title: '', campusId: assessment.campus_id, assessmentId: assessment.id, fields: [...requiredProfileFields], questions: [question()] }) }}><Plus size={16}/> Add questionnaire</button>}
      <div className="table-filter-grid">
        <input className="h-10 min-w-0 rounded-md border border-slate-300 bg-white px-3" type="search" aria-label="Search questionnaires" placeholder="Search questionnaires…" value={questionnaireSearch}
          onChange={e => updateViewParams({ 'questionnaire-search': e.target.value || null, 'questionnaires.page': null }, true)}/>
      </div>
      <div className="panel table-scroll management-table"><table>
        <thead><tr><th scope="col">Questionnaire</th><th scope="col">Questions</th><th scope="col">Actions</th></tr></thead>
        <tbody>{surveyPage.rows.map(survey => <Fragment key={survey.id}><tr><td>{survey.title}</td><td>{survey.questions.length}</td><td><div className="flex flex-wrap gap-2">
          <button type="button" className="outline-button" aria-expanded={expandedQuestionnaire === survey.id}
            aria-controls={expandedQuestionnaire === survey.id ? 'questions-' + survey.id : undefined}
            onClick={() => setExpandedQuestionnaire(current => current === survey.id ? null : survey.id)}>
            {expandedQuestionnaire === survey.id ? 'Hide questions' : 'View questions'}
          </button>
          <button className="outline-button" onClick={() => { setMessage(''); setTaking(null); setDraft(survey) }}>Edit</button>
          {survey.assessmentId && <button className="outline-button" disabled={busy} onClick={async () => {
            setBusy(true)
            const { error } = await supabase!.from('survey_questionnaires').update({ public_enabled: !survey.publicEnabled }).eq('id', survey.id).select('id').single()
            setBusy(false)
            if (error) { setMessage(error.message); return }
            setSurveys(current => current.map(item => item.id === survey.id ? { ...item, publicEnabled: !survey.publicEnabled } : item))
            setMessage(survey.publicEnabled ? 'Survey link closed.' : 'Survey link opened.')
          }}>{survey.publicEnabled ? 'Close link' : 'Publish link'}</button>}
          {survey.assessmentId && survey.publicEnabled && <button className="outline-button" onClick={async () => {
            const link = new URL('/survey/' + survey.id, window.location.origin).href
            try { await navigator.clipboard.writeText(link); setMessage('Survey link copied.') }
            catch { window.prompt('Copy survey link', link) }
          }}>Copy link</button>}
          <button className="outline-button" onClick={() => { setMessage(''); setDraft(null); setGroup({ ...emptyGroup, year: access.terms.find(term => term.id === assessments.find(item => item.id === survey.assessmentId)?.academic_term_id)?.academic_year ?? currentYear ?? '', campus: access.campuses.find(c => c.id === survey.campusId)?.name ?? '' }); setAnswers({}); setStep(1); setProfile({}); setTaking(survey) }}>Record response</button>
          <button className="outline-button" disabled={busy} onClick={async () => {
            if (!window.confirm(`Delete “${survey.title}”? Submitted responses will be kept.`)) return
            setBusy(true)
            const { error } = await supabase!.from('survey_questionnaires').delete().eq('id', survey.id)
            setBusy(false)
            if (error) { setMessage(error.message); return }
            setSurveys(surveys.filter(item => item.id !== survey.id))
            setMessage('Questionnaire deleted.')
            if (draft?.id === survey.id) setDraft(null)
            if (taking?.id === survey.id) setTaking(null)
          }}>Delete</button>
        </div></td></tr>
        {expandedQuestionnaire === survey.id && <tr><td colSpan={3}>
          <section id={'questions-' + survey.id} className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <h3 className="form-section-title mb-3">{survey.title}</h3>
            {visibleSurveyInstructions(survey.instructions) && <p className="mb-4 whitespace-pre-wrap">{survey.instructions}</p>}
            <ol className="list-decimal space-y-4 pl-5">
              {survey.questions.map(question => <li key={question.id}>
                <span className="font-semibold">{question.prompt}</span>
                {question.required && <span className="ml-1 text-red-700" aria-label="required">*</span>}
                <ul className="mt-1 flex flex-wrap gap-2">
                  {question.options.map(option => <li key={option.id} className="rounded border border-slate-200 bg-white px-2 py-1">
                    {option.label} <span className="text-slate-500">· Score {option.score}</span>
                  </li>)}
                </ul>
              </li>)}
            </ol>
          </section>
        </td></tr>}
        </Fragment>)}</tbody>
      </table>{!surveyPage.rows.length && <p className="p-3">No questionnaires match this view.</p>}</div>
      {surveyPage.controls}
      {draft && <form className="panel space-y-4" onSubmit={async e => {
        e.preventDefault()
        if (!draft.title.trim() || !draft.questions.length || draft.questions.some(q =>
          !q.prompt.trim() || q.options.length < 2 || q.options.some(o => !o.label.trim() || !o.score.trim() || !Number.isFinite(Number(o.score))) ||
          new Set(q.options.map(o => o.label.trim().toLowerCase())).size !== q.options.length
        )) {
          setMessage('Enter a title and question text. Each question needs at least two distinct option labels with numeric scores.')
          return
        }
        const parent = assessments.find(item => item.id === draft.assessmentId)
        if (!parent) { setMessage('Select an assessment for this questionnaire.'); return }
        const saved = { ...draft, title: draft.title.trim(), campusId: parent.campus_id, fields: surveyProfileFields(draft.fields) }
        setBusy(true)
        const { error } = await supabase!.from('survey_questionnaires').upsert({ id: saved.id, definition: saved, campus_id: saved.campusId ?? null, assessment_id: saved.assessmentId })
        setBusy(false)
        if (error) { setMessage(error.message); return }
        setSurveys(surveys.some(s => s.id === saved.id) ? surveys.map(s => s.id === saved.id ? saved : s) : [...surveys, saved])
        setDraft(null)
        setMessage('Questionnaire saved.')
      }}>
        <h2 className="form-title">{surveys.some(s => s.id === draft.id) ? 'Edit questionnaire' : 'New questionnaire'}</h2>
        <label className="form-field"><span>Questionnaire title</span><input required value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label>
        <label className="form-field"><span>Assessment</span><FormSelect required value={draft.assessmentId ?? ''} onValueChange={assessmentId => setDraft({ ...draft, assessmentId })}>
          <option value="">Select an assessment</option>
          {assessments.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </FormSelect></label>
        <label className="form-field"><span>Introduction</span><textarea className="rounded border p-2" rows={4} value={draft.intro ?? ''} onChange={e => setDraft({ ...draft, intro: e.target.value })}/></label>
        <label className="form-field"><span>Question instructions</span><textarea className="rounded border p-2" rows={3} value={draft.instructions ?? ''} onChange={e => setDraft({ ...draft, instructions: e.target.value })}/></label>
        <fieldset className="rounded border border-slate-200 p-3"><legend className="form-section-title">Required profile fields</legend>
          <p className="mb-2 text-sm text-slate-600">Name, Birthday, and Gender are required for every response.</p>
          <div className="flex flex-wrap gap-4">{profileFields.map(field => <label key={field} className="flex items-center gap-2"><input type="checkbox" disabled={requiredProfileFields.some(required => required === field)} checked={surveyProfileFields(draft.fields).includes(field)} onChange={e => {
            const fields = surveyProfileFields(draft.fields)
            setDraft({ ...draft, fields: e.target.checked ? [...fields, field] : fields.filter(item => item !== field) })
          }}/>{field}</label>)}</div>
        </fieldset>
        {draft.questions.map((q, index) => <fieldset key={q.id} className="rounded-lg border border-slate-200 p-4">
          <legend className="form-section-title">Question {index + 1}</legend>
          <label className="form-field"><span>Question text</span><input required value={q.prompt} onChange={e => updateQuestion({ ...q, prompt: e.target.value })}/></label>
          <label className="my-3 flex items-center gap-2"><input type="checkbox" checked={q.required} onChange={e => updateQuestion({ ...q, required: e.target.checked })}/> Required answer</label>
          <h3 className="form-section-title">Answer options</h3>
          {q.options.map((o, i) => <div key={o.id} className="grid grid-cols-[minmax(0,1fr)_4.25rem_2.5rem] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_2.5rem] sm:gap-3">
            <label className="form-field min-w-0"><span>Option {i + 1} label</span><input className="h-10 min-w-0" required value={o.label} onChange={e => updateQuestion({ ...q, options: q.options.map(item => item.id === o.id ? { ...item, label: e.target.value } : item) })}/></label>
            <label className="form-field min-w-0"><span>Score</span><input className="h-10 min-w-0" type="number" step="any" required value={o.score} onChange={e => updateQuestion({ ...q, options: q.options.map(item => item.id === o.id ? { ...item, score: e.target.value } : item) })}/></label>
            <button type="button" aria-label={`Remove option ${i + 1}`} title={q.options.length <= 2 ? 'At least two options are required' : 'Remove option'} className="grid size-10 place-items-center rounded-md border border-slate-200 text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={q.options.length <= 2} onClick={() => updateQuestion({ ...q, options: q.options.filter(item => item.id !== o.id) })}><Trash2 size={16} aria-hidden="true"/></button>
          </div>)}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="primary-button" onClick={() => updateQuestion({ ...q, options: [...q.options, { ...option(), label: '' }] })}><Plus size={16}/> Add option</button>
            <button type="button" className="outline-button disabled:opacity-40" disabled={draft.questions.length <= 1} onClick={() => setDraft({ ...draft, questions: draft.questions.filter(item => item.id !== q.id) })}>Remove question</button>
          </div>
        </fieldset>)}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="primary-button" onClick={() => setDraft({ ...draft, questions: [...draft.questions, question()] })}><Plus size={16}/> Add question</button>
          <button className="primary-button" disabled={busy}>Save questionnaire</button>
          <button type="button" className="outline-button" onClick={() => setDraft(null)}>Cancel</button>
        </div>
      </form>}
      {taking && <form key={step} className="panel space-y-4" onSubmit={async e => {
        e.preventDefault()
        if (step < 3) { setStep(step + 1); return }
        const college = colleges.find(item => item.campus === group.campus && item.name === group.college)
        if (!campuses.includes(group.campus) || !college?.programs.includes(group.program) || !years.includes(group.year)) {
          setStep(2)
          setMessage('Review the academic year, campus, college, and program before submitting.')
          return
        }
        const response = id()
        const submitted = new Date().toISOString()
        const assessment = assessments.find(item => item.id === taking.assessmentId)
        const term = access.terms.find(item => item.id === assessment?.academic_term_id)
        const context = { ...group, term: term?.code, response, submitted, survey: taking.title }
        const rows = taking.questions.map(q => {
          const selected = q.options.find(o => o.id === answers[q.id])
          return { ...context, question: q.prompt, answer: selected?.label ?? '', score: selected ? Number(selected.score) : '' as const }
        })
        const campusId = access.campuses.find(c => c.name === group.campus)?.id
        if (!campusId || (taking.campusId && taking.campusId !== campusId)) {
          setStep(2)
          setMessage('Select a campus assigned to this questionnaire.')
          return
        }
        const record = { id: response, profile, answers: rows }
        setBusy(true)
        const { error } = await supabase!.from('survey_submissions').insert({ ...record, campus_id: campusId })
        setBusy(false)
        if (error) { setMessage(error.message); return }
        setSubmissions([record, ...submissions])
        setProfile({})
        setTaking(null)
        setMessage('Response recorded.')
      }}>
        <p className="text-sm text-brand">Step {step} of 3</p>
        <h2 className="form-title">{taking.title}</h2>
        <h3 className="form-section-title">{['Introduction', 'Personal and academic information', 'Questionnaire'][step - 1]}</h3>
        {step === 1 && <>
          <RichText html={assessments.find(item => item.id === taking.assessmentId)?.welcome_message ?? ''}/>
          <RichText html={assessments.find(item => item.id === taking.assessmentId)?.description ?? ''}/>
          <p className="whitespace-pre-wrap">{taking.intro}</p>
          <label className="form-field"><span>Email</span><input required type="email" value={profile.Email ?? ''} onChange={e => setProfile({ ...profile, Email: e.target.value })}/></label>
        </>}
        {step === 2 && <>
        <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
          <Select required label="Academic year" value={group.year} choices={years} empty="Select year" onChange={year => setGroup({ ...group, year })}/>
          <Select required label="Campus" value={group.campus} choices={taking.campusId ? access.campuses.filter(c => c.id === taking.campusId).map(c => c.name) : campuses} empty="Select campus" onChange={campus => setGroup({ ...group, campus, college: '', program: '' })}/>
          <Select required label="College" value={group.college} choices={colleges.filter(c => c.campus === group.campus).map(c => c.name)} empty="Select college" onChange={college => setGroup({ ...group, college, program: '' })}/>
          <Select required label="Program" value={group.program} choices={colleges.filter(c => c.campus === group.campus && c.name === group.college).flatMap(c => c.programs)} empty="Select program" onChange={program => setGroup({ ...group, program })}/>
          <label className="form-field"><span>Year level</span><input required type="number" min="1" step="1" value={group.level} onChange={e => setGroup({ ...group, level: e.target.value })}/></label>
        </div>
        {surveyProfileFields(taking.fields).map(field => field === 'Gender'
          ? <Select key={field} required label={field} choices={['Male', 'Female', 'LGBTQIA+ member', 'Prefer not to say']} value={profile[field] ?? ''} empty="Select an option" onChange={value => setProfile({ ...profile, [field]: value })}/>
          : <label className="form-field" key={field}><span>{field}</span>{field === 'Birthday' ? <DatePicker required max={new Date().toLocaleDateString('sv-SE')} value={profile[field] ?? ''} onValueChange={value => setProfile({ ...profile, [field]: value })}/> : <input required type={field === 'Contact number' ? 'tel' : 'text'} value={profile[field] ?? ''} onChange={e => setProfile({ ...profile, [field]: e.target.value })}/>} </label>
        )}
        </>}
        {step === 3 && <>
          {visibleSurveyInstructions(taking.instructions) && <p className="whitespace-pre-wrap">{taking.instructions}</p>}
          {taking.questions.map((q, index) => <fieldset key={q.id} className="rounded-lg border border-slate-200 p-4">
            <legend className="form-section-title">{index + 1}. {q.prompt}{q.required && <span className="text-red-700" aria-hidden="true"> *</span>}</legend>
            <div className="flex flex-wrap gap-3">{q.options.map(o => <label key={o.id} className="flex items-center gap-2 rounded border px-3 py-2">
              <input type="radio" name={q.id} required={q.required} checked={answers[q.id] === o.id} onChange={() => setAnswers({ ...answers, [q.id]: o.id })}/>{o.label}
            </label>)}</div>
            {!q.required && answers[q.id] && <button type="button" className="outline-button mt-2" onClick={() => setAnswers({ ...answers, [q.id]: '' })}>Clear answer</button>}
          </fieldset>)}
        </>}
        <div className="flex gap-2">
          {step > 1 && <button type="button" className="outline-button" disabled={busy} onClick={() => setStep(step - 1)}>Back</button>}
          <button className="primary-button" disabled={busy}>{step === 3 ? 'Submit response' : 'Next'}</button>
          <button type="button" className="outline-button" disabled={busy} onClick={() => { setTaking(null); setProfile({}) }}>Cancel</button>
        </div>
      </form>}
    </>}
  </div>
}

function AnswerTable({ submission }: { submission: Submission }) {
  const page = useTablePage('answers-' + submission.id, submission.answers)
  return <div className="table-scroll management-table"><table>
    <thead><tr><th scope="col">Question</th><th scope="col">Selected answer</th><th scope="col">Score</th></tr></thead>
    <tbody>{page.rows.map((row, index) => <tr key={index}><td>{row.question}</td><td>{row.answer || 'Unanswered'}</td><td>{row.score === '' ? '—' : row.score}</td></tr>)}</tbody>
  </table>{page.controls}</div>
}

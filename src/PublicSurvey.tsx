import { visibleSurveyInstructions } from './lib/surveyInstructions'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle } from 'lucide-react'
import { AppLogo, type Branding } from './AppSettings'
import { supabase } from './lib/supabase'
import { requiredProfileFields, surveyProfileFields } from './lib/surveyProfile'
import { DatePicker, FormSelect } from './components/ui/form-controls'
import { RichText } from './components/ui/rich-text'
import type { ReactNode } from 'react'
import { Feedback } from './components/ui/feedback'

type PublicDefinition = {
  title: string; assessment: string; term: string; description: string; welcome: string
  intro: string | null; instructions: string | null; fields: string[] | null
  catalog: { id: string; campus: string; college: string; program: string }[]
  questions: { id: string; prompt: string; required: boolean; options: { id: string; label: string }[] }[]
}

function Choice({ label, value, options, onChange }: {
  label: string; value: string; options: [string, string][]; onChange: (value: string) => void
}) {
  return <label className="form-field"><span>{label}</span><FormSelect required value={value} onValueChange={onChange}>
    <option value="">Select an option</option>
    {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
  </FormSelect></label>
}
const choices = (names: string[]): [string, string][] => [...new Set(names)].map(name => [name, name])

type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null }
type FullscreenRoot = HTMLElement & { webkitRequestFullscreen?: () => void | Promise<void> }

function isFullscreen() {
  return Boolean(document.fullscreenElement || (document as FullscreenDocument).webkitFullscreenElement)
}

export function PublicSurvey({ surveyId, branding }: { surveyId: string; branding: Branding }) {
  const [survey, setSurvey] = useState<PublicDefinition | null>(null)
  const [error, setError] = useState('')
  const [step, setStep] = useState(0)
  const [profile, setProfile] = useState<Record<string, string>>({})
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [campus, setCampus] = useState('')
  const [college, setCollege] = useState('')
  const [program, setProgram] = useState('')
  const [level, setLevel] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [fullscreenMessage, setFullscreenMessage] = useState('')

  useEffect(() => {
    const change = () => {
      if (isFullscreen()) setFullscreenMessage('')
    }
    const failed = () => setFullscreenMessage('Fullscreen is unavailable in this browser or view. You can continue here.')
    document.addEventListener('fullscreenchange', change)
    document.addEventListener('webkitfullscreenchange', change)
    document.addEventListener('fullscreenerror', failed)
    document.addEventListener('webkitfullscreenerror', failed)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      document.removeEventListener('webkitfullscreenchange', change)
      document.removeEventListener('fullscreenerror', failed)
      document.removeEventListener('webkitfullscreenerror', failed)
    }
  }, [])

  const enterFullscreen = () => {
    if (isFullscreen()) return
    const root = document.documentElement as FullscreenRoot
    const standard = document.fullscreenEnabled !== false ? root.requestFullscreen : undefined
    const request = standard ?? root.webkitRequestFullscreen
    const failed = () => setFullscreenMessage('Fullscreen is unavailable in this browser or view. You can continue here.')
    if (!request) { failed(); return }
    setFullscreenMessage('')
    try {
      void Promise.resolve(request.call(root)).catch(failed)
    } catch { failed() }
  }

  useEffect(() => {
    if (!supabase) { setError('The survey service is unavailable.'); return }
    let live = true
    void supabase.rpc('open_survey', { survey_id: surveyId }).then(({ data, error }) => {
      if (!live) return
      if (error || !data) setError('This survey link is unavailable or has been closed.')
      else setSurvey(data as PublicDefinition)
    })
    return () => { live = false }
  }, [surveyId])

  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [step, survey, done])
  useEffect(() => {
    if (!survey) return
    const previousTitle = document.title
    document.title = survey.assessment.trim() || survey.title
    return () => { document.title = previousTitle }
  }, [survey])

  const screens: { title: string; content: ReactNode; valid?: boolean }[] = []
  const updateProfile = (field: string, value: string) => setProfile(current => ({ ...current, [field]: value }))

  if (survey) {
    screens.push(
      {
        title: survey.assessment.trim() || survey.title,
        content: null,
      },
      {
        title: 'Welcome',
        content: survey.welcome ? <RichText html={survey.welcome}/> : <p>Thank you for taking the time to complete this assessment.</p>,
      },
      {
        title: 'About this assessment',
        content: <>
          <RichText html={survey.description}/>
          {survey.intro && <p className="whitespace-pre-wrap">{survey.intro}</p>}
          {visibleSurveyInstructions(survey.instructions) && <p className="whitespace-pre-wrap">{survey.instructions}</p>}
        </>,
      },
      {
        title: 'What’s your email address?',
        valid: Boolean(profile.Email?.trim()),
        content: <label className="form-field"><span>Email address</span><input type="email" autoComplete="email" required maxLength={254} value={profile.Email ?? ''} onChange={e => updateProfile('Email', e.target.value)}/></label>,
      },
    )

    const prompts: Record<string, string> = {
      Name: 'What’s your name?',
      Birthday: 'When is your birthday?',
      Gender: 'How do you describe your gender?',
      'Contact number': 'What number can we reach you at?',
      'Home address': 'What’s your home address?',
    }
    const fields = surveyProfileFields(survey.fields)
    for (const field of fields) {
      screens.push({
        title: prompts[field] ?? `What is your ${field.toLowerCase()}?`,
        valid: Boolean(profile[field]?.trim()),
        content: field === 'Gender'
          ? <Choice label="Gender" options={choices(['Male', 'Female', 'LGBTQIA+ member', 'Prefer not to say'])} value={profile[field] ?? ''} onChange={value => updateProfile(field, value)}/>
          : <label className="form-field"><span>{field}</span>
            {field === 'Birthday'
              ? <DatePicker required max={new Date().toLocaleDateString('sv-SE')} value={profile[field] ?? ''} onValueChange={value => updateProfile(field, value)}/>
              : <input type={field === 'Contact number' ? 'tel' : 'text'} required maxLength={500} value={profile[field] ?? ''} onChange={e => updateProfile(field, e.target.value)}/>}
          </label>,
      })
    }

    const campusOptions = choices(survey.catalog.map(item => item.campus))
    screens.push(
      {
        title: 'Which campus do you study at?',
        valid: Boolean(campus),
        content: campusOptions.length
          ? <Choice label="Campus" value={campus} options={campusOptions} onChange={value => { if (value !== campus) { setCampus(value); setCollege(''); setProgram('') } }}/>
          : <p>No programs are available for this survey. Ask the assessment coordinator before continuing.</p>,
      },
      {
        title: 'Which college are you in?',
        valid: Boolean(college),
        content: <Choice label="College" value={college} options={choices(survey.catalog.filter(item => item.campus === campus).map(item => item.college))} onChange={value => { if (value !== college) { setCollege(value); setProgram('') } }}/>,
      },
      {
        title: 'What program are you taking?',
        valid: Boolean(program),
        content: <Choice label="Program" value={program} options={survey.catalog.filter(item => item.campus === campus && item.college === college).map(item => [item.id, item.program])} onChange={setProgram}/>,
      },
      {
        title: 'What year level are you in?',
        valid: Boolean(level),
        content: <Choice label="Year level" value={level} onChange={setLevel}
          options={[[ '1', 'First Year' ], [ '2', 'Second Year' ], [ '3', 'Third Year' ], [ '4', 'Fourth Year' ]]}/>,
      },
    )

    const scaleLabels = new Map<string, string>()
    const instructionLines = (survey.instructions ?? '').split(/\r?\n/)
    const scaleLine = /^\s*(\d+)\s*[—–-]\s*(\S.*)$/
    for (const line of instructionLines) {
      const match = scaleLine.exec(line)
      if (match) scaleLabels.set(match[1], match[2])
    }
    survey.questions.forEach(question => {
      const displaysScale = question.options.length > 0 && question.options.every(option => scaleLabels.has(option.label.trim()))
      const guidance = visibleSurveyInstructions(displaysScale ? instructionLines.filter(line => !scaleLine.test(line)).join('\n').trim() : survey.instructions)
      screens.push({
        title: question.prompt,
        valid: !question.required || Boolean(answers[question.id]),
        content: <>
          {guidance && <div className="mt-5 mb-6 space-y-2 rounded-md bg-brand-soft px-4 py-4 text-sm leading-relaxed text-slate-800 sm:px-5">
            {guidance.replace(/\s+There are no right or wrong answers\./, '\n\nThere are no right or wrong answers.').split(/\n\s*\n/).map((paragraph, index) =>
              <p key={index} className="mb-0 whitespace-pre-wrap">{paragraph}</p>
            )}
          </div>}
          <fieldset className="space-y-3" aria-labelledby="survey-screen-title">
            {question.options.map(option => <label key={option.id} className="flex cursor-pointer items-center gap-3 rounded-md border border-slate-200 px-4 py-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
              <input type="radio" name={question.id} required={question.required} checked={answers[question.id] === option.id} onChange={() => setAnswers(current => ({ ...current, [question.id]: option.id }))}/>
              <span>{displaysScale
                ? <><strong>{option.label}</strong> — {scaleLabels.get(option.label.trim())}</>
                : option.label}</span>
            </label>)}
            {!question.required && answers[question.id] && <button type="button" className="outline-button" onClick={() => setAnswers(current => {
              const next = { ...current }; delete next[question.id]; return next
            })}>Clear answer</button>}
          </fieldset>
        </>,
      })
    })
  }
  const screen = screens[step]
  const last = step === screens.length - 1

  return <main className="public-survey grid min-h-dvh place-items-center bg-slate-50 px-4 py-8 sm:px-6 sm:py-12">
    <div className="w-full max-w-2xl space-y-4">
    {error && <Feedback message={error} kind="error" onClose={() => { if (survey) setError('') }}/>}
    {!survey && !error && <div role="status" className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-8 text-slate-700 shadow-sm">
      <LoaderCircle className="size-5 animate-spin text-brand" aria-hidden="true"/> Loading survey…
    </div>}
    {survey && done && <section className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm sm:px-10">
      <CheckCircle2 className="mx-auto mb-5 size-20 text-brand sm:size-24" strokeWidth={1.5} aria-hidden="true"/>
      <h1 ref={heading} tabIndex={-1} className="mb-2 text-2xl font-bold text-slate-900">Response submitted</h1>
      <p className="m-0 text-slate-600">Thank you for completing {survey.title}.</p>
      <a href={window.location.pathname} className="mt-6 inline-flex min-h-10 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover" onClick={e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        setError(''); setProfile({}); setAnswers({}); setCampus(''); setCollege(''); setProgram(''); setLevel('')
        setStep(0)
        setDone(false)
        window.scrollTo(0, 0)
      }}>Start a new assessment</a>
    </section>}
    {survey && screen && !done && <form key={step} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" onSubmit={async e => {
      e.preventDefault()
      setError('')
      if (screen.valid === false) { setError('Please answer this question before continuing.'); return }
      if (!last) {
        setStep(step + 1)
        window.scrollTo(0, 0)
        return
      }
      if (busy) return
      if (!requiredProfileFields.every(field => survey.fields?.includes(field))) {
        setError('This survey isn’t ready to save your profile answers. Contact the assessment coordinator.')
        return
      }
      setBusy(true)
      try {
        const result = await supabase!.rpc('submit_survey', { survey_id: surveyId, program_id: program, year_level: Number(level), profile_data: profile, selections: answers })
        if (result.error) setError('Your response could not be submitted. Check your selections and confirm the link is still open.')
        else { setDone(true); setProfile({}); setAnswers({}); window.scrollTo(0, 0) }
      } finally { setBusy(false) }
    }}>
      {step === 0 ? <div className="flex flex-col items-center gap-5 px-6 py-14 text-center sm:px-12 sm:py-18">
        <h1 ref={heading} tabIndex={-1} className="m-0 break-words text-3xl font-bold leading-tight text-slate-900 focus:outline-none sm:text-4xl">
          {screen.title}
        </h1>
        <p className="m-0 text-base font-semibold text-brand">{survey.term}</p>
        <button className="primary-button mt-2" type="submit" onClick={enterFullscreen}>Get started <ArrowRight aria-hidden="true"/></button>
      </div> : <>
      <div className="space-y-4 border-b border-slate-200 bg-brand-soft px-5 py-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <AppLogo url={branding.logo_url}/>
            <div className="min-w-0">
              <p className="m-0 break-words font-semibold text-slate-900">{survey.assessment}</p>
              <p className="m-0 text-sm text-slate-600">{survey.term}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="whitespace-nowrap text-sm font-medium text-slate-700">Step {step + 1} of {screens.length}</span>
          </div>
        </div>
        {fullscreenMessage && <p className="m-0 text-sm text-slate-700" role="status">{fullscreenMessage}</p>}
        <div role="progressbar" aria-label="Survey progress" aria-valuemin={0} aria-valuemax={screens.length} aria-valuenow={step + 1}
          className="h-2 overflow-hidden rounded-full bg-white">
          <div className="h-full rounded-full bg-brand" style={{ width: ((step + 1) / screens.length) * 100 + '%' }}/>
        </div>
      </div>
      <div className="space-y-4 px-5 py-7 text-base leading-relaxed text-slate-700 sm:px-8 sm:py-9">
        <h1 id="survey-screen-title" ref={heading} tabIndex={-1} className="m-0 text-2xl font-bold leading-tight text-slate-900 focus:outline-none sm:text-3xl">
          {screen.title}
        </h1>
        {screen.content}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 px-5 py-4 sm:px-8">
        {step > 0 && <button type="button" className="outline-button" disabled={busy} onClick={() => { setError(''); setStep(step - 1); window.scrollTo(0, 0) }}><ArrowLeft aria-hidden="true"/> Back</button>}
        <button className="primary-button ml-auto" disabled={busy}>
          {busy ? 'Submitting…' : last ? 'Submit response' : 'Continue'}
          {!busy && !last && <ArrowRight aria-hidden="true"/>}
        </button>
      </div>
      </>}
    </form>}
    </div>
  </main>
}

import { useEffect, useMemo, useRef, useState } from 'react'
import type { DashboardAccess } from './DashboardAuth'
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js'

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip)
import { supabase } from './lib/supabase'

type ProgramCount = { campus: string; college: string; program: string; submission_count: number }
type Summary = { total: number; programs: ProgramCount[] }

export function useSubmissionOverview(termId: string | undefined) {
  const [result, setResult] = useState<{ termId: string; summary: Summary | null; error: string }>()

  useEffect(() => {
    if (!termId || !supabase) return
    let active = true
    void supabase.rpc('dashboard_submission_counts_for_term', { selected_term: termId }).then(result => {
      if (!active) return
      if (result.error) {
        setResult({ termId, summary: null, error: result.error.code === 'PGRST202'
          ? 'Apply Supabase migration 202612010013_dashboard_term_filter.sql to show submission counts.'
          : 'Could not load submission counts. Reload the page to try again.' })
      } else {
        setResult({ termId, summary: result.data as Summary, error: '' })
      }
    })
    return () => { active = false }
  }, [termId])

  return result?.termId === termId && result ? result : { summary: null, error: '' }
}

type ChartRow = { label: string; shortLabel?: string; detail?: string; count: number }

function initials(name: string) {
  const words = name.split(/[\s-]+/).filter(word => word && !/^(of|in|and)$/i.test(word))
  return words.length > 1 ? words.map(word => word[0]).join('').toUpperCase() : name
}

const campusLabels: Record<string, string> = {
  'Main Campus': 'MMC',
  'Bongabong Campus': 'MBC',
  'Calapan City Campus': 'MCC',
}

function groupCounts(rows: ProgramCount[], group: 'campus' | 'college'): ChartRow[] {
  const groups = new Map<string, ChartRow>()
  for (const row of rows) {
    const label = row[group]
    const detail = group === 'college' ? row.campus : undefined
    const key = JSON.stringify([label, detail])
    const entry = groups.get(key) ?? { label, detail, count: 0 }
    entry.count += row.submission_count
    groups.set(key, entry)
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

function SubmissionChart({ title, rows }: { title: string; rows: ChartRow[] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [page, setPage] = useState(0)
  const pageSize = 6
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1)
  const currentPage = Math.min(page, lastPage)
  const visible = useMemo(() => rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize), [rows, currentPage])
  const max = Math.max(1, rows[0]?.count ?? 0)

  useEffect(() => {
    if (!canvas.current || !visible.length) return
    const chart = new Chart(canvas.current, {
      type: 'bar',
      data: {
        labels: visible.map(row => row.label),
        datasets: [{
          label: 'Submissions',
          data: visible.map(row => row.count),
          backgroundColor: '#177245',
          borderRadius: 4,
          maxBarThickness: 40,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { right: 8 } },
        scales: {
          y: { beginAtZero: true, suggestedMax: max, ticks: { precision: 0, maxTicksLimit: 5, color: '#50665e' } },
          x: {
            grid: { display: false },
            ticks: {
              autoSkip: false,
              maxRotation: 0,
              color: '#142b25',
              callback(value) {
                const row = visible[Number(value)]
                const label = row?.shortLabel || this.getLabelForValue(Number(value))
                const limit = Math.max(5, Math.min(22, Math.floor((this.chart.width - 52) / visible.length / 8)))
                if (label.length <= limit) return label
                const breakAt = label.lastIndexOf(' ', limit)
                const split = breakAt > 0 ? breakAt : limit
                const rest = label.slice(split).trimStart()
                return [label.slice(0, split), rest.length > limit ? rest.slice(0, limit - 1).trimEnd() + '…' : rest]
              },
            },
          },
        },
        plugins: {
          tooltip: {
            callbacks: { afterTitle: items => visible[items[0]?.dataIndex]?.detail ?? '' },
          },
        },
      },
    })
    return () => chart.destroy()
  }, [visible, max])

  return <section className="panel submission-chart">
    <h3>{title}</h3>
    {rows.length ? <>
      <div className="submission-chart-canvas">
        <canvas ref={canvas} aria-hidden="true"/>
      </div>
      <ul className="sr-only" aria-label={title}>
        {visible.map((row, index) => <li key={index}>{row.label}{row.detail ? ` (${row.detail})` : ''}, {row.count.toLocaleString()} submissions</li>)}
      </ul>
      {lastPage > 0 && <div className="submission-chart-pagination" role="group" aria-label={`${title} chart pagination`}>
        <span aria-live="polite">{currentPage * pageSize + 1}–{currentPage * pageSize + visible.length} of {rows.length}</span>
        <button className="outline-button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <button className="outline-button" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</button>
      </div>}
    </> : <p className="text-sm text-slate-600">No records available.</p>}
  </section>
}

export function ProgramSubmissions({ summary, error, access }: ReturnType<typeof useSubmissionOverview> & { access: DashboardAccess }) {
  const charts = useMemo(() => {
    if (!summary) return []
    const campuses = new Map(access.campuses.map(campus => [campus.name, campus]))
    const colleges = new Map(access.colleges.map(college => [JSON.stringify([college.campus_id, college.name]), college]))
    const findCollege = (campus: string | undefined, college: string) =>
      colleges.get(JSON.stringify([campus ? campuses.get(campus)?.id : undefined, college]))

    return [
      { title: 'Responses by program', rows: summary.programs.map(row => ({
        label: row.program,
        shortLabel: findCollege(row.campus, row.college)?.programs.find(program => program.name === row.program)?.code || initials(row.program),
        detail: `${row.college} · ${row.campus}`,
        count: row.submission_count,
      })) },
      { title: 'Responses by college', rows: groupCounts(summary.programs, 'college').map(row => ({
        ...row, shortLabel: findCollege(row.detail, row.label)?.code || initials(row.label),
      })) },
      { title: 'Responses by campus', rows: groupCounts(summary.programs, 'campus').map(row => ({
        ...row, shortLabel: campusLabels[row.label] || campuses.get(row.label)?.code || initials(row.label),
      })) },
    ]
  }, [access, summary])

  return <section className="program-submissions" aria-labelledby="submission-charts-title">
    <div className="submission-charts-heading">
      <h2 id="submission-charts-title">Survey responses</h2>
      <p>Submissions for the selected term in your dashboard scope.</p>
    </div>
    {error ? <p className="panel" role="alert">{error}</p>
      : !summary ? <p className="panel" role="status">Loading submission counts…</p>
      : <div className="submission-chart-grid">
        {charts.map(chart => <SubmissionChart key={chart.title} {...chart}/>)}
      </div>}
  </section>
}

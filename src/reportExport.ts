export type ReportRow = {
  response: string
  submitted: string
  survey: string
  year: string
  campus: string
  college: string
  program: string
  level: string
  question: string
  answer: string
  score: number | ''
}

export type ReportSubmission = { id: string; profile: Record<string, string>; answers: ReportRow[] }
const metadata = ['Name', 'Program', 'Year level', 'Gender', 'Questionnaire', 'Academic year', 'Campus', 'College', 'Response ID', 'Submitted (UTC)']

export function profileValue(profile: Record<string, string>, field: string) {
  return Object.entries(profile).find(([key]) => key.toLowerCase() === field.toLowerCase())?.[1] ?? ''
}

function responseMatrix(submissions: ReportSubmission[]) {
  const questions = new Map<string, string>()
  const rows = submissions.map(submission => {
    const first = submission.answers[0]
    const counts = new Map<string, number>()
    const answers = new Map<string, string>()
    for (const row of submission.answers) {
      const prompt = row.question.trim()
      if (!prompt) continue
      const occurrence = (counts.get(prompt) ?? 0) + 1
      counts.set(prompt, occurrence)
      const key = JSON.stringify([prompt, occurrence])
      questions.set(key, occurrence === 1 ? prompt : `${prompt} (${occurrence})`)
      answers.set(key, row.answer)
    }
    const level = first?.level ?? ''
    const base = [
      profileValue(submission.profile, 'Name'), first?.program ?? '', level && Number.isFinite(Number(level)) ? Number(level) : level,
      profileValue(submission.profile, 'Gender'), first?.survey ?? '', first?.year ?? '',
      first?.campus ?? '', first?.college ?? '', submission.id, first?.submitted ?? '',
    ]
    return { base, answers }
  })
  return {
    headers: [...metadata, ...questions.values()],
    values: rows.map(({ base, answers }) => [...base, ...[...questions.keys()].map(key => answers.get(key) ?? '')]),
  }
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function csvCell(value: string | number) {
  const escaped = typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(value) ? "'" + value : String(value)
  return '"' + escaped.replaceAll('"', '""') + '"'
}

export async function exportReport(format: 'csv' | 'xlsx' | 'pdf', submissions: ReportSubmission[]) {
  const { headers, values } = responseMatrix(submissions)
  if (format === 'csv') {
    download(new Blob(['\uFEFF', [headers, ...values].map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'survey-report.csv')
    return
  }
  if (format === 'xlsx') {
    const { Workbook } = await import('exceljs')
    const workbook = new Workbook()
    const sheet = workbook.addWorksheet('Responses', { views: [{ state: 'frozen', ySplit: 1 }] })
    sheet.addRow(headers)
    sheet.addRows(values)
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF37306B' } }
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } }
    const widths = [26, 36, 13, 20, 32, 17, 22, 30, 38, 27]
    sheet.columns.forEach((column, index) => { column.width = widths[index] ?? 38; column.alignment = { wrapText: true, vertical: 'top' } })
    const buffer = await workbook.xlsx.writeBuffer()
    download(new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'survey-report.xlsx')
    return
  }
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const pdf = new jsPDF({ orientation: 'landscape', format: 'a3' })
  pdf.setFontSize(18)
  pdf.text('Survey report', 14, 15)
  autoTable(pdf, {
    startY: 22,
    head: [headers],
    body: values,
    styles: { fontSize: 9, overflow: 'linebreak' },
    headStyles: { fillColor: [55, 48, 107] },
    showHead: 'everyPage',
    horizontalPageBreak: true,
    horizontalPageBreakRepeat: [0, 8],
    columnStyles: Object.fromEntries(headers.map((_, index) => [index, { cellWidth: index === 8 ? 38 : index === 2 ? 20 : 37 }])),
    margin: { top: 22, bottom: 16 },
    didDrawPage: ({ pageNumber }) => {
      pdf.setFontSize(9)
      pdf.text('Page ' + pageNumber, 14, pdf.internal.pageSize.getHeight() - 8)
    },
  })
  pdf.save('survey-report.pdf')
}

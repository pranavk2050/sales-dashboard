export function formatCr(value) {
  if (value === null || value === undefined) return '—'
  return `₹${value.toFixed(2)} Cr`
}

export function formatDate(iso) {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return `${d}.${m}.${y}`
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function formatMonth(yyyymm) {
  if (!yyyymm) return '—'
  const [y, m] = yyyymm.split('-')
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`
}

export function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const MONTH_ABBR = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

export function formatShortMonth(yyyymm) {
  if (!yyyymm) return '—'
  const [y, m] = yyyymm.split('-')
  return `${MONTH_ABBR[Number(m) - 1]} ${y}`
}

export function formatWeekLabel(weekStartIso) {
  if (!weekStartIso) return '—'
  const [, m, d] = weekStartIso.split('-')
  return `${d}.${m}`
}

// "Q4 FY27" when both present, else whichever exists, else em-dash.
export function expectedLabel(quarter, fy) {
  return [quarter, fy].filter(Boolean).join(' ') || '—'
}

// Derives the quote/proposal submission state for an opportunity from its submitted date and
// (optional) target submission date. Returns { state, label, tone, date }.
export function quoteStatus(o) {
  const submitted = o?.proposal_submitted_date
  const due = o?.quote_due_date
  if (submitted) {
    return { state: 'submitted', label: `Submitted ${formatDate(submitted)}`, tone: 'green', date: submitted }
  }
  if (due) {
    const today = new Date().toISOString().slice(0, 10)
    if (due < today) {
      const days = Math.round((new Date(today) - new Date(due)) / 86400000)
      return { state: 'overdue', label: `Overdue ${days}d (due ${formatDate(due)})`, tone: 'red', date: due }
    }
    return { state: 'pending', label: `Due ${formatDate(due)}`, tone: 'amber', date: due }
  }
  return { state: 'none', label: 'Not submitted', tone: 'gray', date: null }
}

export const FY_OPTIONS = ['FY25', 'FY26', 'FY27', 'FY28', 'FY29', 'FY30']
export const QUARTER_OPTIONS = ['Q1', 'Q2', 'Q3', 'Q4']

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CATEGORICAL, GRID, INK } from '../../lib/colors'

const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4']
const NO_FY = 'No FY'

// One stacked bar per financial year; segments are the four quarters. FYs sorted ascending,
// with any quarter-but-no-FY rows collected under a trailing "No FY" column.
function aggregateByFy(opportunities) {
  const byFy = new Map()
  for (const o of opportunities) {
    if (!QUARTERS.includes(o.expected_quarter)) continue
    const fy = o.expected_fy || NO_FY
    if (!byFy.has(fy)) byFy.set(fy, { fy, Q1: 0, Q2: 0, Q3: 0, Q4: 0 })
    const bucket = byFy.get(fy)
    bucket[o.expected_quarter] += 1
  }
  return Array.from(byFy.values()).sort((a, b) => {
    if (a.fy === NO_FY) return 1
    if (b.fy === NO_FY) return -1
    return a.fy.localeCompare(b.fy)
  })
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const total = payload.reduce((sum, p) => sum + (p.value ?? 0), 0)
  return (
    <div className="bg-white border border-gray-200 rounded shadow-sm px-3 py-2 text-sm">
      <div className="font-medium text-gray-900">{label} · {total} total</div>
      {payload.filter((p) => p.value > 0).map((p) => (
        <div key={p.dataKey} className="text-gray-600">{p.dataKey}: {p.value}</div>
      ))}
    </div>
  )
}

export default function QuarterCountChart({ opportunities }) {
  const data = aggregateByFy(opportunities)
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4">
      <h3 className="text-sm font-medium text-gray-700 mb-3">Count by financial year &amp; quarter</h3>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="fy" tick={{ fontSize: 11, fill: INK.muted }} />
          <YAxis tick={{ fontSize: 11, fill: INK.muted }} width={30} allowDecimals={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(0,0,0,0.03)' }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {QUARTERS.map((q, i) => (
            <Bar key={q} dataKey={q} stackId="fy" fill={CATEGORICAL[i]} maxBarSize={48} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

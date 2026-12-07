import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCr } from '../../lib/format'
import { GRID, INK, SERIES_1 } from '../../lib/colors'

const TOP_N = 12

// Total value per customer, biggest first. With ~60 customers a flat bar-per-customer chart is
// unreadable, so everything past the top N is folded into a single "Others" bar.
function aggregateByCustomer(opportunities) {
  const totals = new Map()
  for (const o of opportunities) {
    const key = o.customer ?? 'Unknown'
    totals.set(key, (totals.get(key) ?? 0) + (o.tentative_value_cr ?? 0))
  }
  const sorted = Array.from(totals, ([customer, value]) => ({ customer, value }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value)

  if (sorted.length <= TOP_N) return sorted
  const top = sorted.slice(0, TOP_N)
  const othersValue = sorted.slice(TOP_N).reduce((sum, d) => sum + d.value, 0)
  return [...top, { customer: `Others (${sorted.length - TOP_N})`, value: othersValue }]
}

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const { customer, value } = payload[0].payload
  return (
    <div className="bg-white border border-gray-200 rounded shadow-sm px-3 py-2 text-sm">
      <div className="font-medium text-gray-900">{customer}</div>
      <div className="text-gray-600">{formatCr(value)}</div>
    </div>
  )
}

export default function ValueByCustomerChart({ opportunities }) {
  const data = aggregateByCustomer(opportunities)
  const height = Math.max(180, data.length * 30 + 20)
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4">
      <h3 className="text-sm font-medium text-gray-700 mb-3">Value by customer (top {TOP_N})</h3>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 56, left: 8, bottom: 4 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" tick={{ fontSize: 11, fill: INK.muted }} tickFormatter={(v) => `₹${v}`} />
          <YAxis
            type="category"
            dataKey="customer"
            tick={{ fontSize: 11, fill: INK.muted }}
            width={150}
            interval={0}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(0,0,0,0.03)' }} />
          <Bar dataKey="value" fill={SERIES_1} radius={[0, 4, 4, 0]} maxBarSize={22}>
            <LabelList
              dataKey="value"
              position="right"
              formatter={(v) => formatCr(v)}
              style={{ fontSize: 11, fill: INK.secondary }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

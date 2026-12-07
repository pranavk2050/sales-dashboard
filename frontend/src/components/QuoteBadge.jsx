import { quoteStatus } from '../lib/format'

const TONE = {
  green: 'bg-green-50 text-green-700 border-green-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  gray: 'bg-gray-50 text-gray-500 border-gray-200',
}

// Compact quote submitted / not-submitted / overdue badge used in the table and drawer.
export default function QuoteBadge({ opportunity }) {
  const { label, tone } = quoteStatus(opportunity)
  return (
    <span className={`inline-block whitespace-nowrap rounded border px-1.5 py-0.5 text-xs ${TONE[tone]}`}>
      {label}
    </span>
  )
}

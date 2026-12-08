export const TIME_FILTERS = ['Day', 'Week', 'Month', 'Hour']
export const CHART_TYPES = ['Bar', 'Line', 'Area']

/** Canonical status → color for every Analysis chart. */
export const STATUS_COLORS = {
  Approved: '#22c55e',
  Settled: '#3b82f6',
  Rejected: '#ef4444',
  'Authentication Rejected (MPI Reject)': '#dc2626',
  'Payment Expired': '#f97316',
  Pending: '#eab308',
  Refund: '#a855f7',
  'Refund Calculated (RC)': '#9333ea',
  'Refund Pending': '#c084fc',
  'Refund Pending (RFM)': '#c084fc',
  'Refund Rejected': '#7e22ce',
  'Refund Failed': '#6b21a8',
  Voided: '#64748b',
  Total: '#475569',
}

/** Stable palette for unknown statuses / categories (hash by name). */
export const STATUS_FALLBACK_PALETTE = [
  '#0d9488',
  '#0284c7',
  '#4f46e5',
  '#db2777',
  '#ca8a04',
  '#65a30d',
  '#0891b2',
  '#7c3aed',
  '#be123c',
  '#57534e',
]

const STATUS_COLORS_LOWER = Object.fromEntries(
  Object.entries(STATUS_COLORS).map(([k, v]) => [k.toLowerCase(), v]),
)

/** Resolve a consistent color for a status (or funnel step) name. */
export function statusColor(name) {
  if (name == null || name === '') return '#94a3b8'
  const key = String(name).trim()
  if (STATUS_COLORS[key]) return STATUS_COLORS[key]
  const lower = key.toLowerCase()
  if (STATUS_COLORS_LOWER[lower]) return STATUS_COLORS_LOWER[lower]
  let hash = 0
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  return STATUS_FALLBACK_PALETTE[hash % STATUS_FALLBACK_PALETTE.length]
}

export const REPORT_ACCEPT = '.csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

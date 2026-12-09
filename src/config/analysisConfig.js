export const TIME_FILTERS = ['Day', 'Week', 'Month', 'Hour']
export const CHART_TYPES = ['Bar', 'Line', 'Area']

/**
 * Canonical status → color for every Analysis chart.
 * Each status uses a distinct hue (avoid clustering refunds in purple).
 */
export const STATUS_COLORS = {
  Approved: '#16a34a', // green
  Settled: '#2563eb', // blue
  Rejected: '#dc2626', // red
  'Authentication Rejected (MPI Reject)': '#e11d48', // rose
  'Payment Expired': '#ea580c', // orange
  Pending: '#ca8a04', // gold
  Refund: '#0d9488', // teal
  'Refund Calculated (RC)': '#4f46e5', // indigo
  'Refund Pending': '#0284c7', // sky
  'Refund Pending (RFM)': '#0891b2', // cyan
  'Refund Rejected': '#db2777', // fuchsia
  'Refund Failed': '#b45309', // brown
  Voided: '#64748b', // slate
  Total: '#1e293b', // charcoal
}

/**
 * PGW / decline reason colors — independent hues (not all reds).
 * Matched case-insensitively via statusColor().
 */
export const ERROR_MESSAGE_COLORS = {
  '94': '#7c2d12', // dark rust
  'Customer Cancellation': '#0f766e', // teal
  'Do Not Honour': '#b91c1c', // deep red
  'Insufficient Funds': '#a16207', // mustard
  'Invalid Response': '#6d28d9', // violet
  'Refer to Card Issuer': '#1d4ed8', // royal blue
  'Transaction not Permitted to Terminal': '#be185d', // pink
  'Expired Card': '#c2410c', // burnt orange
  'Suspected Fraud': '#9f1239', // wine
  'Invalid Card Number': '#4338ca', // indigo
  'Lost Card': '#86198f', // plum
  'Stolen Card': '#9a3412', // brick
  'Pick Up Card': '#115e59', // dark teal
  'Restricted Card': '#4c1d95', // deep purple
  'Allowable PIN Tries Exceeded': '#854d0e', // brown
  'Invalid Merchant': '#1e40af', // navy
  'Format Error': '#334155', // slate
  'System Error': '#57534e', // stone
  'Issuer Unavailable': '#0369a1', // sky
  Unknown: '#78716c', // warm gray
}

/** Stable palette for unknown labels — max hue separation. */
export const STATUS_FALLBACK_PALETTE = [
  '#16a34a', // green
  '#2563eb', // blue
  '#dc2626', // red
  '#ca8a04', // gold
  '#0d9488', // teal
  '#db2777', // fuchsia
  '#4f46e5', // indigo
  '#ea580c', // orange
  '#65a30d', // lime
  '#0891b2', // cyan
  '#b45309', // brown
  '#7c3aed', // violet
  '#be123c', // crimson
  '#0284c7', // sky
  '#15803d', // forest
  '#c026d3', // magenta
]

const STATUS_COLORS_LOWER = Object.fromEntries(
  Object.entries(STATUS_COLORS).map(([k, v]) => [k.toLowerCase(), v]),
)
const ERROR_MESSAGE_COLORS_LOWER = Object.fromEntries(
  Object.entries(ERROR_MESSAGE_COLORS).map(([k, v]) => [k.toLowerCase(), v]),
)

function hashToPalette(key, palette) {
  let hash = 0
  for (let i = 0; i < key.length; i++) hash = (hash * 33 + key.charCodeAt(i)) >>> 0
  // Spread across palette with golden-ratio step to reduce near-collisions
  const idx = Math.floor(((hash * 0.618033988749895) % 1) * palette.length)
  return palette[idx]
}

/** Resolve a consistent color for status, funnel step, or error/reason label. */
export function statusColor(name) {
  if (name == null || name === '') return '#94a3b8'
  const key = String(name).trim()
  if (STATUS_COLORS[key]) return STATUS_COLORS[key]
  if (ERROR_MESSAGE_COLORS[key]) return ERROR_MESSAGE_COLORS[key]
  const lower = key.toLowerCase()
  if (STATUS_COLORS_LOWER[lower]) return STATUS_COLORS_LOWER[lower]
  if (ERROR_MESSAGE_COLORS_LOWER[lower]) return ERROR_MESSAGE_COLORS_LOWER[lower]
  return hashToPalette(key, STATUS_FALLBACK_PALETTE)
}

export const REPORT_ACCEPT = '.csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

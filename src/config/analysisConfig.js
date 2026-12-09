export const TIME_FILTERS = ['Hour', 'Day', 'Week', 'Month']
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

/**
 * Payment channel colors — fixed, distinct hues shared across every Analysis chart.
 */
export const CHANNEL_COLORS = {
  VNQR: '#0ea5e9', // sky
  Visa: '#1d4ed8', // royal blue
  MasterCard: '#ea580c', // orange
  MOMO: '#a21caf', // magenta
  ONEPAY: '#7c3aed', // violet
  ShopeePay: '#e11d48', // rose
  ZALOPAY: '#0284c7', // light blue
  VNPAY: '#15803d', // forest
  WebPay: '#0f766e', // teal
  VIETTELPAY: '#b91c1c', // red
  JCB: '#1e3a8a', // navy
  AMEX: '#0369a1', // azure
  APPLEPAY: '#334155', // slate
  Other: '#94a3b8', // gray
}

/**
 * User Defined 2 / payment group colors — distinct from each other and stable across charts.
 */
export const PAYMENT_GROUP_COLORS = {
  CC: '#2563eb', // blue
  EWALLET: '#db2777', // fuchsia
  IPP: '#ca8a04', // gold
  WEBPAY: '#0d9488', // teal
  Other: '#94a3b8',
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
  '#f97316', // bright orange
  '#14b8a6', // aqua
  '#8b5cf6', // soft violet
  '#84cc16', // chartreuse
]

const STATUS_COLORS_LOWER = Object.fromEntries(
  Object.entries(STATUS_COLORS).map(([k, v]) => [k.toLowerCase(), v]),
)
const ERROR_MESSAGE_COLORS_LOWER = Object.fromEntries(
  Object.entries(ERROR_MESSAGE_COLORS).map(([k, v]) => [k.toLowerCase(), v]),
)
const CHANNEL_COLORS_LOWER = Object.fromEntries(
  Object.entries(CHANNEL_COLORS).map(([k, v]) => [k.toLowerCase(), v]),
)
const PAYMENT_GROUP_COLORS_LOWER = Object.fromEntries(
  Object.entries(PAYMENT_GROUP_COLORS).map(([k, v]) => [k.toLowerCase(), v]),
)

function hashToPalette(key, palette) {
  let hash = 2166136261
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  // Spread across palette with golden-ratio step to reduce near-collisions
  const unit = ((hash >>> 0) * 0.618033988749895) % 1
  const idx = Math.floor(unit * palette.length)
  return palette[idx]
}

/**
 * Resolve a consistent color for status, channel, payment group, funnel step, or reason.
 * Same label → same color on every Analysis chart.
 * Labels like "VNQR · Approved" use the status segment color when known.
 */
export function statusColor(name) {
  if (name == null || name === '') return '#94a3b8'
  const key = String(name).trim()
  if (STATUS_COLORS[key]) return STATUS_COLORS[key]
  if (CHANNEL_COLORS[key]) return CHANNEL_COLORS[key]
  if (PAYMENT_GROUP_COLORS[key]) return PAYMENT_GROUP_COLORS[key]
  if (ERROR_MESSAGE_COLORS[key]) return ERROR_MESSAGE_COLORS[key]
  const lower = key.toLowerCase()
  if (STATUS_COLORS_LOWER[lower]) return STATUS_COLORS_LOWER[lower]
  if (CHANNEL_COLORS_LOWER[lower]) return CHANNEL_COLORS_LOWER[lower]
  if (PAYMENT_GROUP_COLORS_LOWER[lower]) return PAYMENT_GROUP_COLORS_LOWER[lower]
  if (ERROR_MESSAGE_COLORS_LOWER[lower]) return ERROR_MESSAGE_COLORS_LOWER[lower]

  const sep = key.lastIndexOf(' · ')
  if (sep !== -1) {
    const right = key.slice(sep + 3).trim()
    const left = key.slice(0, sep).trim()
    // Prefer channel hue so stacked "Channel · Status" series stay distinct
    if (CHANNEL_COLORS[left] || CHANNEL_COLORS_LOWER[left.toLowerCase()]) {
      return statusColor(left)
    }
    if (STATUS_COLORS[right] || STATUS_COLORS_LOWER[right.toLowerCase()]) {
      return statusColor(right)
    }
    if (ERROR_MESSAGE_COLORS[right] || ERROR_MESSAGE_COLORS_LOWER[right.toLowerCase()]) {
      return statusColor(right)
    }
  }

  return hashToPalette(key, STATUS_FALLBACK_PALETTE)
}

/** Alias — same resolver used for any chart series label. */
export const seriesColor = statusColor

export const REPORT_ACCEPT = '.csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

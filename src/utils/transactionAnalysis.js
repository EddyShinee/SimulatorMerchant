import { statusColor } from '../config/analysisConfig.js'

function cellText(cell) {
  const label = cell.querySelector('label')
  return (label ? label.textContent : cell.textContent).trim()
}

/** Detect login / empty responses before parsing transaction table. */
export function analyzeHtmlResponse(html, finalUrl = '') {
  const text = typeof html === 'string' ? html : ''
  const lower = text.toLowerCase()
  const urlLower = (finalUrl || '').toLowerCase()

  if (
    urlLower.includes('/login') ||
    lower.includes('login to my.2c2p.com') ||
    lower.includes('id="loginform"') ||
    /<title>[^<]*login[^<]*<\/title>/i.test(text)
  ) {
    return {
      kind: 'login',
      error: 'login_page',
    }
  }

  if (!text.trim()) {
    return { kind: 'empty', error: 'empty_response' }
  }

  return { kind: 'unknown', error: null }
}

/** Parse HTML table.table from 2C2P merchant portal into row objects. */
export function parseHtmlTable(html) {
  const precheck = analyzeHtmlResponse(html)
  if (precheck.kind === 'login') {
    return { error: 'login_page', rows: [] }
  }
  if (precheck.kind === 'empty') {
    return { error: 'empty_response', rows: [] }
  }

  const doc = new DOMParser().parseFromString(html, 'text/html')
  const table = doc.querySelector('table.table')
  if (!table) return { error: 'no_table', rows: [] }

  const trs = [...table.querySelectorAll('tr')]
  if (trs.length < 2) return { error: 'No data rows found in table', rows: [] }

  let headers = []
  for (const row of trs) {
    if (row.querySelector('td.header')) {
      headers = [...row.querySelectorAll('td.header')].map(cellText)
      break
    }
  }

  const dataRows = []
  const seen = new Set()

  for (const row of trs) {
    const borderCells = row.querySelectorAll('td.border')
    if (!borderCells.length) continue

    const rowData = [...borderCells].map(cellText)
    const lastBorder = row.querySelector('td.last-border')
    if (lastBorder) rowData.push(cellText(lastBorder))

    if (!rowData.some((c) => c.trim())) continue
    const key = rowData.join('\0')
    if (seen.has(key)) continue
    seen.add(key)
    dataRows.push(rowData)
  }

  if (!dataRows.length) return { error: 'No data rows found', rows: [] }

  const colCount = dataRows[0].length
  if (!headers.length) {
    headers = Array.from({ length: colCount }, (_, i) => `Column_${i + 1}`)
  } else if (headers.length < colCount) {
    for (let i = headers.length; i < colCount; i++) headers.push(`Column_${i + 1}`)
  } else if (headers.length > colCount) {
    headers = headers.slice(0, colCount)
  }

  const rows = dataRows.map((cells) => {
    const obj = {}
    headers.forEach((h, i) => {
      obj[h] = cells[i] ?? ''
    })
    return obj
  })

  return { error: null, rows, headers: headers.slice(0, colCount) }
}

/**
 * Parse portal datetime strings:
 * - DD/MM/YYYY HH:MM:SS (HTML .xls)
 * - YYYY/MM/DD HH:MM:SS (CSV export)
 * Optional seconds; also accepts `-` separators.
 */
export function parseDateTime(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null
  const s = dateStr.trim()
  if (!s || s === '-') return null

  let m = s.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (m) {
    const [, dd, mm, yyyy, hh, min, ss = '0'] = m
    const d = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(min),
      Number(ss)
    )
    return Number.isNaN(d.getTime()) ? null : d
  }

  m = s.match(/^(\d{4})[\/\-](\d{2})[\/\-](\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (m) {
    const [, yyyy, mm, dd, hh, min, ss = '0'] = m
    const d = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(min),
      Number(ss)
    )
    return Number.isNaN(d.getTime()) ? null : d
  }

  return null
}

/** True when status counts as a successful payment. */
export function isSuccessStatus(status) {
  return status === 'Approved' || status === 'Settled'
}

/** True when status counts as a decline in SR denominator. */
export function isDeclineStatus(status) {
  if (!status) return false
  if (status === 'Rejected') return true
  return /rejected/i.test(status) && !/^refund\b/i.test(status)
}

export function isExpiredStatus(status) {
  return status === 'Payment Expired'
}

export function isRefundStatus(status) {
  if (!status) return false
  return /^refund\b/i.test(status) || status === 'Refund Calculated (RC)'
}

export function findColumn(columns, ...patterns) {
  for (const col of columns) {
    const lower = col.toLowerCase()
    if (patterns.every((p) => lower.includes(p))) return col
  }
  for (const col of columns) {
    const lower = col.toLowerCase()
    if (patterns.some((p) => lower.includes(p))) return col
  }
  return null
}

export function enrichTransactionRows(rows, columns) {
  const datetimeCol = findColumn(columns, 'date', 'time') || findColumn(columns, 'date')
  const statusCol = findColumn(columns, 'status')
  const amountCol =
    findColumn(columns, 'transaction amount') || findColumn(columns, 'amount')
  const channelCol =
    findColumn(columns, 'channel code') ||
    findColumn(columns, 'payment channel') ||
    findColumn(columns, 'channel')
  const invoiceCol = findColumn(columns, 'invoice')
  const responseCol =
    findColumn(columns, 'response code') ||
    findColumn(columns, 'resp code') ||
    findColumn(columns, 'response')

  const enriched = rows
    .map((row) => {
      const parsedDateTime = datetimeCol ? parseDateTime(row[datetimeCol]) : null
      const status = statusCol ? String(row[statusCol] || '').trim() : ''
      let transactionAmount = null
      if (amountCol) {
        const raw = String(row[amountCol] || '')
          .replace(/,/g, '')
          .replace(/\s/g, '')
        const n = Number(raw)
        transactionAmount = Number.isFinite(n) ? n : null
      }
      const channel = channelCol ? String(row[channelCol] || '').trim() || null : null
      const invoiceNo = invoiceCol ? String(row[invoiceCol] || '').trim() || null : null
      const responseCode = responseCol ? String(row[responseCol] || '').trim() || null : null
      return {
        ...row,
        parsedDateTime,
        status,
        transactionAmount,
        channel,
        invoiceNo,
        responseCode,
      }
    })
    .filter((r) => r.parsedDateTime)

  return {
    rows: enriched,
    datetimeCol,
    statusCol,
    amountCol,
    channelCol,
    invoiceCol,
    responseCol,
  }
}

function startOfIsoWeek(d) {
  const day = d.getDay() || 7
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  copy.setDate(copy.getDate() - day + 1)
  return copy
}

export function addTimeBucket(rows, filterType) {
  const groupCol =
    filterType === 'Week'
      ? 'weekBucket'
      : filterType === 'Month'
        ? 'monthBucket'
        : filterType === 'Hour'
          ? 'hourBucket'
          : filterType === 'Minute'
            ? 'minuteBucket'
            : 'dayBucket'
  const xLabel = filterType

  const bucketed = rows.map((row) => {
    const d = row.parsedDateTime
    if (!d) return { ...row, [groupCol]: null }

    const pad = (n) => String(n).padStart(2, '0')
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

    let bucket
    if (filterType === 'Week') {
      const weekStart = startOfIsoWeek(d)
      bucket = `${weekStart.getFullYear()}-${pad(weekStart.getMonth() + 1)}-${pad(weekStart.getDate())}`
    } else if (filterType === 'Month') {
      bucket = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
    } else if (filterType === 'Hour') {
      bucket = `${date} ${pad(d.getHours())}:00`
    } else if (filterType === 'Minute') {
      bucket = `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    } else {
      bucket = date
    }
    return { ...row, [groupCol]: bucket }
  })

  return { rows: bucketed, groupCol, xLabel }
}

export function countByGroupAndStatus(rows, groupCol) {
  const map = new Map()
  for (const row of rows) {
    if (!row[groupCol] || !row.status) continue
    const key = `${row[groupCol]}|${row.status}`
    map.set(key, (map.get(key) || 0) + 1)
  }
  return [...map.entries()].map(([key, count]) => {
    const idx = key.lastIndexOf('|')
    return { bucket: key.slice(0, idx), status: key.slice(idx + 1), count }
  })
}

export function rateByGroupAndStatus(rows, groupCol) {
  const counts = countByGroupAndStatus(rows, groupCol)
  const totals = new Map()
  for (const { bucket, count } of counts) {
    totals.set(bucket, (totals.get(bucket) || 0) + count)
  }
  return counts.map(({ bucket, status, count }) => ({
    bucket,
    status,
    count,
    total: totals.get(bucket) || 0,
    rate: totals.get(bucket) ? Math.round((count / totals.get(bucket)) * 10000) / 100 : 0,
  }))
}

export function sumAmountByGroupAndStatus(rows, groupCol) {
  const map = new Map()
  for (const row of rows) {
    if (!row[groupCol] || !row.status || row.transactionAmount == null) continue
    const key = `${row[groupCol]}|${row.status}`
    map.set(key, (map.get(key) || 0) + row.transactionAmount)
  }
  return [...map.entries()].map(([key, totalAmount]) => {
    const idx = key.lastIndexOf('|')
    return { bucket: key.slice(0, idx), status: key.slice(idx + 1), totalAmount }
  })
}

export function sumAmountByStatus(rows) {
  const map = new Map()
  for (const row of rows) {
    if (!row.status || row.transactionAmount == null) continue
    map.set(row.status, (map.get(row.status) || 0) + row.transactionAmount)
  }
  return [...map.entries()].map(([status, totalAmount]) => ({ status, totalAmount }))
}

export function sumAmountByChannel(rows) {
  const map = new Map()
  for (const row of rows) {
    if (!row.channel || row.transactionAmount == null) continue
    map.set(row.channel, (map.get(row.channel) || 0) + row.transactionAmount)
  }
  return [...map.entries()]
    .map(([channel, totalAmount]) => ({ channel, totalAmount }))
    .sort((a, b) => b.totalAmount - a.totalAmount)
}

function roundPct(n) {
  return Math.round(n * 10000) / 100
}

function statusTotals(rows) {
  const counts = {}
  for (const r of rows) {
    if (r.status) counts[r.status] = (counts[r.status] || 0) + 1
  }
  const approved = counts.Approved || 0
  const settled = counts.Settled || 0
  let rejected = 0
  let expired = 0
  let refund = 0
  let pending = counts.Pending || 0
  for (const [status, n] of Object.entries(counts)) {
    if (isDeclineStatus(status)) rejected += n
    if (isExpiredStatus(status)) expired += n
    if (isRefundStatus(status)) refund += n
  }
  const srDenom = approved + settled + rejected + expired
  return { counts, approved, settled, rejected, expired, pending, refund, srDenom }
}

export function computeConversionMetrics(rows) {
  const { counts, approved, settled, rejected, expired, pending, refund, srDenom } =
    statusTotals(rows)
  const srCount = approved + settled
  const funnelSteps = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([step, count]) => ({
      step,
      count,
      fill: statusColor(step),
    }))
  const funnel = [{ step: 'Total', count: rows.length, fill: statusColor('Total') }, ...funnelSteps]

  const successAmount = rows
    .filter((r) => isSuccessStatus(r.status) && r.transactionAmount != null)
    .reduce((s, r) => s + r.transactionAmount, 0)
  const lostAmount = rows
    .filter(
      (r) =>
        (isDeclineStatus(r.status) || isExpiredStatus(r.status)) && r.transactionAmount != null
    )
    .reduce((s, r) => s + r.transactionAmount, 0)
  const refundAmount = rows
    .filter((r) => isRefundStatus(r.status) && r.transactionAmount != null)
    .reduce((s, r) => s + r.transactionAmount, 0)

  const successRows = rows.filter((r) => isSuccessStatus(r.status))
  const feeAmount = successRows.reduce((s, r) => s + (r.feeAmount || 0) + (r.vatAmount || 0), 0)
  const netAmount = successRows.reduce(
    (s, r) => s + (r.netAmount != null ? r.netAmount : r.transactionAmount || 0),
    0
  )
  const mdrAmount = successRows.reduce((s, r) => s + (r.mdrAmount ?? r.feeAmount ?? 0), 0)
  const vatAmount = successRows.reduce((s, r) => s + (r.vatAmount || 0), 0)
  const transFeesAmount = successRows.reduce((s, r) => s + (r.transFeesAmount || 0), 0)

  return {
    statusCounts: counts,
    approved,
    settled,
    rejected,
    expired,
    pending,
    refund,
    srCount,
    srRate: srDenom > 0 ? roundPct(srCount / srDenom) : 0,
    declineRate: srDenom > 0 ? roundPct(rejected / srDenom) : 0,
    expiredRate: srDenom > 0 ? roundPct(expired / srDenom) : 0,
    funnel,
    successAmount,
    lostAmount,
    refundAmount,
    feeAmount,
    netAmount,
    mdrAmount,
    vatAmount,
    transFeesAmount,
  }
}

export function successRateByChannel(rows) {
  const channels = [...new Set(rows.map((r) => r.channel).filter(Boolean))].sort()
  return channels
    .map((channel) => {
      const slice = rows.filter((r) => r.channel === channel)
      const { approved, settled, rejected, expired, srDenom } = statusTotals(slice)
      const srCount = approved + settled
      return {
        channel,
        total: slice.length,
        srCount,
        srRate: srDenom > 0 ? roundPct(srCount / srDenom) : 0,
        declineRate: srDenom > 0 ? roundPct(rejected / srDenom) : 0,
        expiredRate: srDenom > 0 ? roundPct(expired / srDenom) : 0,
      }
    })
    .sort((a, b) => b.total - a.total)
}

export function successRateByPaymentGroup(rows) {
  const groups = [...new Set(rows.map((r) => r.paymentGroup).filter(Boolean))].sort()
  return groups
    .map((group) => {
      const slice = rows.filter((r) => r.paymentGroup === group)
      const { approved, settled, rejected, expired, srDenom } = statusTotals(slice)
      const srCount = approved + settled
      const amount = slice
        .filter((r) => isSuccessStatus(r.status) && r.transactionAmount != null)
        .reduce((s, r) => s + r.transactionAmount, 0)
      return {
        group,
        total: slice.length,
        srCount,
        srRate: srDenom > 0 ? roundPct(srCount / srDenom) : 0,
        declineRate: srDenom > 0 ? roundPct(rejected / srDenom) : 0,
        expiredRate: srDenom > 0 ? roundPct(expired / srDenom) : 0,
        amount,
      }
    })
    .sort((a, b) => b.total - a.total)
}

export function countByResponseDescription(rows) {
  const map = new Map()
  for (const row of rows) {
    const desc = row.responseDescription
    if (!desc) continue
    map.set(desc, (map.get(desc) || 0) + 1)
  }
  return [...map.entries()]
    .map(([description, count]) => ({ description, count }))
    .sort((a, b) => b.count - a.count)
}

export function countByCardType(rows) {
  const map = new Map()
  for (const row of rows) {
    const type = row.cardType
    if (!type) continue
    map.set(type, (map.get(type) || 0) + 1)
  }
  return [...map.entries()]
    .map(([cardType, count]) => ({ cardType, count }))
    .sort((a, b) => b.count - a.count)
}

export function countByCountry(rows, limit = 15) {
  const map = new Map()
  for (const row of rows) {
    const country = row.country
    if (!country) continue
    map.set(country, (map.get(country) || 0) + 1)
  }
  return [...map.entries()]
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}

export function computeFeeBreakdown(rows) {
  const success = rows.filter((r) => isSuccessStatus(r.status))
  return {
    mdr: success.reduce((s, r) => s + (r.mdrAmount ?? r.feeAmount ?? 0), 0),
    transFees: success.reduce((s, r) => s + (r.transFeesAmount || 0), 0),
    vat: success.reduce((s, r) => s + (r.vatAmount || 0), 0),
    net: success.reduce(
      (s, r) => s + (r.netAmount != null ? r.netAmount : r.transactionAmount || 0),
      0
    ),
    count: success.length,
  }
}

export function countByChannelAndStatus(rows) {
  return countByGroupAndStatus(rows, 'channel')
}

/**
 * Count rows by time bucket × category for StatusTimeChart.
 * Keeps the top N categories by volume; folds the rest into otherLabel when set.
 */
export function countByTimeAndCategory(
  rows,
  timeFilter,
  categoryKey,
  { topN = 10, otherLabel = null } = {}
) {
  const { rows: bucketed, groupCol } = addTimeBucket(rows, timeFilter)
  const catTotals = new Map()
  for (const row of bucketed) {
    const cat = row[categoryKey]
    if (!cat || !row[groupCol]) continue
    catTotals.set(cat, (catTotals.get(cat) || 0) + 1)
  }
  const top = [...catTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([k]) => k)
  const topSet = new Set(top)

  const map = new Map()
  for (const row of bucketed) {
    if (!row[groupCol]) continue
    let cat = row[categoryKey]
    if (!cat) continue
    if (!topSet.has(cat)) {
      if (!otherLabel) continue
      cat = otherLabel
    }
    const key = `${row[groupCol]}|${cat}`
    map.set(key, (map.get(key) || 0) + 1)
  }
  return [...map.entries()].map(([key, count]) => {
    const idx = key.lastIndexOf('|')
    return { bucket: key.slice(0, idx), status: key.slice(idx + 1), count }
  })
}

/**
 * Count by time bucket × (channel · status) for StatusTimeChart.
 * Keeps the top channel-status pairs by total volume.
 */
export function countByTimeChannelStatus(rows, timeFilter, { topPairs = 12 } = {}) {
  const { rows: bucketed, groupCol } = addTimeBucket(rows, timeFilter)
  const pairTotals = new Map()
  for (const row of bucketed) {
    if (!row[groupCol] || !row.channel || !row.status) continue
    const pair = `${row.channel} · ${row.status}`
    pairTotals.set(pair, (pairTotals.get(pair) || 0) + 1)
  }
  const top = [...pairTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topPairs)
    .map(([k]) => k)
  const topSet = new Set(top)

  const map = new Map()
  for (const row of bucketed) {
    if (!row[groupCol] || !row.channel || !row.status) continue
    const pair = `${row.channel} · ${row.status}`
    if (!topSet.has(pair)) continue
    const key = `${row[groupCol]}|${pair}`
    map.set(key, (map.get(key) || 0) + 1)
  }
  return [...map.entries()].map(([key, count]) => {
    const idx = key.indexOf('|')
    return { bucket: key.slice(0, idx), status: key.slice(idx + 1), count }
  })
}

/** Fee components over time for stacked StatusTimeChart (status = fee type). */
export function feeBreakdownOverTime(rows, timeFilter) {
  const success = rows.filter((r) => isSuccessStatus(r.status))
  const { rows: bucketed, groupCol } = addTimeBucket(success, timeFilter)
  const buckets = new Map()
  for (const row of bucketed) {
    const b = row[groupCol]
    if (!b) continue
    const prev = buckets.get(b) || { bucket: b, mdr: 0, transFees: 0, vat: 0, net: 0 }
    prev.mdr += row.mdrAmount ?? row.feeAmount ?? 0
    prev.transFees += row.transFeesAmount || 0
    prev.vat += row.vatAmount || 0
    prev.net += row.netAmount != null ? row.netAmount : row.transactionAmount || 0
    buckets.set(b, prev)
  }
  const series = []
  for (const row of buckets.values()) {
    series.push({ bucket: row.bucket, status: 'MDR / Fees', count: row.mdr })
    series.push({ bucket: row.bucket, status: 'Trans Fees', count: row.transFees })
    series.push({ bucket: row.bucket, status: 'VAT', count: row.vat })
    series.push({ bucket: row.bucket, status: 'Net Amount', count: row.net })
  }
  return series
}

/**
 * Funnel / status mix over time for StatusTimeChart (status counts per bucket).
 * Omits a Total series so stacked bars sum to volume correctly.
 */
export function funnelOverTime(rows, timeFilter) {
  const { rows: bucketed, groupCol } = addTimeBucket(rows, timeFilter)
  const buckets = [...new Set(bucketed.map((r) => r[groupCol]).filter(Boolean))].sort()
  const series = []
  for (const bucket of buckets) {
    const slice = bucketed.filter((r) => r[groupCol] === bucket)
    const { counts } = statusTotals(slice)
    for (const [status, count] of Object.entries(counts)) {
      series.push({ bucket, status, count })
    }
  }
  return series
}

/**
 * SR / decline / expired rates by time bucket × category (channel or payment group).
 * Returns rows shaped for StatusTimeChart with valueKey 'rate' (srRate by default via `metric`).
 */
export function srMetricsByTimeAndCategory(
  rows,
  timeFilter,
  categoryKey,
  { topN = 8, metric = 'srRate' } = {}
) {
  const { rows: bucketed, groupCol } = addTimeBucket(rows, timeFilter)
  const catTotals = new Map()
  for (const row of bucketed) {
    const cat = row[categoryKey]
    if (!cat || !row[groupCol]) continue
    catTotals.set(cat, (catTotals.get(cat) || 0) + 1)
  }
  const top = [...catTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([k]) => k)
  const topSet = new Set(top)

  const pairKeys = new Set()
  for (const row of bucketed) {
    if (!row[groupCol] || !row[categoryKey] || !topSet.has(row[categoryKey])) continue
    pairKeys.add(`${row[groupCol]}\0${row[categoryKey]}`)
  }

  return [...pairKeys]
    .map((key) => {
      const [bucket, category] = key.split('\0')
      const slice = bucketed.filter((r) => r[groupCol] === bucket && r[categoryKey] === category)
      const { approved, settled, rejected, expired, srDenom } = statusTotals(slice)
      const srCount = approved + settled
      const metrics = {
        srRate: srDenom > 0 ? roundPct(srCount / srDenom) : 0,
        declineRate: srDenom > 0 ? roundPct(rejected / srDenom) : 0,
        expiredRate: srDenom > 0 ? roundPct(expired / srDenom) : 0,
        total: slice.length,
        srCount,
      }
      return {
        bucket,
        status: category,
        count: metrics[metric] ?? metrics.srRate,
        rate: metrics[metric] ?? metrics.srRate,
        ...metrics,
      }
    })
    .sort((a, b) => a.bucket.localeCompare(b.bucket) || b.total - a.total)
}

export function computeHourlyProfile(rows) {
  const hours = Array.from({ length: 24 }, (_, i) => ({
    hour: i,
    label: `${String(i).padStart(2, '0')}:00`,
    count: 0,
    approved: 0,
    declined: 0,
    expired: 0,
  }))
  for (const row of rows) {
    if (!row.parsedDateTime) continue
    const h = row.parsedDateTime.getHours()
    hours[h].count++
    if (isSuccessStatus(row.status)) hours[h].approved++
    if (isDeclineStatus(row.status)) hours[h].declined++
    if (isExpiredStatus(row.status)) hours[h].expired++
  }
  return hours.map((h) => {
    const denom = h.approved + h.declined + h.expired
    return {
      ...h,
      srRate: denom > 0 ? roundPct(h.approved / denom) : 0,
    }
  })
}

export function countByResponseCode(rows) {
  const map = new Map()
  for (const row of rows) {
    if (!row.responseCode) continue
    map.set(row.responseCode, (map.get(row.responseCode) || 0) + 1)
  }
  return [...map.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count)
}

export function topRejectedByAmount(rows, limit = 10) {
  return rows
    .filter((r) => isDeclineStatus(r.status) && r.transactionAmount != null)
    .sort((a, b) => b.transactionAmount - a.transactionAmount)
    .slice(0, limit)
}

export function getRejectedRows(rows) {
  return rows.filter((r) => isDeclineStatus(r.status))
}

function rejectedReasonKey(row) {
  return row.responseDescription || row.responseCode || 'Unknown'
}

/**
 * Insights for Payment Rejected / decline statuses only.
 * @param {object[]} rows - already filtered dashboard rows
 * @param {{ timeFilter?: string, topReasons?: number, topPairs?: number, topAmount?: number }} options
 */
export function computeRejectedInsights(
  rows,
  { timeFilter = 'Day', topReasons = 15, topPairs = 15, topAmount = 15 } = {}
) {
  const rejected = getRejectedRows(rows)
  const totalAll = rows.length
  const count = rejected.length
  const rejectRate = totalAll > 0 ? roundPct(count / totalAll) : 0
  const totalAmount = rejected
    .filter((r) => r.transactionAmount != null)
    .reduce((s, r) => s + r.transactionAmount, 0)

  const reasonMap = new Map()
  for (const row of rejected) {
    const reason = rejectedReasonKey(row)
    const code = row.responseCode || ''
    const prev = reasonMap.get(reason) || { reason, code, count: 0, amount: 0 }
    prev.count += 1
    if (row.responseCode && !prev.code) prev.code = row.responseCode
    if (row.transactionAmount != null) prev.amount += row.transactionAmount
    // Prefer keeping the most common code for this reason
    if (row.responseCode) {
      prev._codes = prev._codes || new Map()
      prev._codes.set(row.responseCode, (prev._codes.get(row.responseCode) || 0) + 1)
    }
    reasonMap.set(reason, prev)
  }

  const byReason = [...reasonMap.values()]
    .map((r) => {
      let code = r.code
      if (r._codes?.size) {
        code = [...r._codes.entries()].sort((a, b) => b[1] - a[1])[0][0]
      }
      const { _codes, ...rest } = r
      return {
        ...rest,
        code,
        share: count > 0 ? roundPct(r.count / count) : 0,
        description: r.reason,
      }
    })
    .sort((a, b) => b.count - a.count)

  const topReason = byReason[0]?.reason || null

  const codeMap = new Map()
  for (const row of rejected) {
    const code = row.responseCode || '—'
    const prev = codeMap.get(code) || { code, count: 0, amount: 0, description: row.responseDescription || '' }
    prev.count += 1
    if (row.transactionAmount != null) prev.amount += row.transactionAmount
    if (row.responseDescription && !prev.description) prev.description = row.responseDescription
    codeMap.set(code, prev)
  }
  const byCode = [...codeMap.values()].sort((a, b) => b.count - a.count)

  const pairMap = new Map()
  for (const row of rejected) {
    const channel = row.channel || '—'
    const reason = rejectedReasonKey(row)
    const key = `${channel}\0${reason}`
    const prev = pairMap.get(key) || { channel, reason, count: 0, amount: 0 }
    prev.count += 1
    if (row.transactionAmount != null) prev.amount += row.transactionAmount
    pairMap.set(key, prev)
  }
  const byChannelReason = [...pairMap.values()].sort((a, b) => b.count - a.count)

  const groupPairMap = new Map()
  for (const row of rejected) {
    const group = row.paymentGroup || '—'
    const reason = rejectedReasonKey(row)
    const key = `${group}\0${reason}`
    const prev = groupPairMap.get(key) || { group, reason, count: 0, amount: 0 }
    prev.count += 1
    if (row.transactionAmount != null) prev.amount += row.transactionAmount
    groupPairMap.set(key, prev)
  }
  const byGroupReason = [...groupPairMap.values()].sort((a, b) => b.count - a.count)

  // For StatusTimeChart: bucket = channel, status = reason (top reasons only for readability)
  const topReasonNames = new Set(byReason.slice(0, 5).map((r) => r.reason))
  const channelReasonSeries = byChannelReason
    .filter((p) => topReasonNames.has(p.reason))
    .map((p) => ({ bucket: p.channel, status: p.reason, count: p.count }))

  const { rows: bucketed, groupCol } = addTimeBucket(rejected, timeFilter)
  const topReasonForTime = new Set(byReason.slice(0, 8).map((r) => r.reason))
  const reasonOverTime = []
  for (const row of bucketed) {
    if (!row[groupCol]) continue
    const reason = rejectedReasonKey(row)
    if (!topReasonForTime.has(reason)) continue
    reasonOverTime.push({
      bucket: row[groupCol],
      status: reason,
      count: 1,
    })
  }
  // Aggregate duplicates
  const timeAgg = new Map()
  for (const item of reasonOverTime) {
    const key = `${item.bucket}|${item.status}`
    timeAgg.set(key, (timeAgg.get(key) || 0) + item.count)
  }
  const reasonOverTimeSeries = [...timeAgg.entries()].map(([key, c]) => {
    const idx = key.lastIndexOf('|')
    return { bucket: key.slice(0, idx), status: key.slice(idx + 1), count: c }
  })

  const topByAmount = rejected
    .filter((r) => r.transactionAmount != null)
    .sort((a, b) => b.transactionAmount - a.transactionAmount)
    .slice(0, topAmount)
    .map((r) => ({
      invoiceNo: r.invoiceNo,
      channel: r.channel,
      status: r.status,
      transactionAmount: r.transactionAmount,
      responseCode: r.responseCode,
      responseDescription: r.responseDescription,
      parsedDateTime: r.parsedDateTime,
      paymentGroup: r.paymentGroup,
    }))

  const uniqueCodes = new Set(rejected.map((r) => r.responseCode).filter(Boolean)).size

  return {
    count,
    rejectRate,
    totalAmount,
    topReason,
    uniqueCodes,
    byReason: byReason.slice(0, topReasons),
    byReasonAll: byReason,
    byCode: byCode.slice(0, topReasons),
    byChannelReason: byChannelReason.slice(0, topPairs),
    byGroupReason: byGroupReason.slice(0, topPairs),
    channelReasonSeries,
    reasonOverTimeSeries,
    topByAmount,
  }
}

export function percentile(sorted, p) {
  if (!sorted.length) return null
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

export function computeAmountPercentiles(rows) {
  const amounts = rows.map((r) => r.transactionAmount).filter((n) => n != null).sort((a, b) => a - b)
  if (!amounts.length) return null
  return {
    p50: percentile(amounts, 0.5),
    p90: percentile(amounts, 0.9),
    p99: percentile(amounts, 0.99),
  }
}

const CSV_SKIP = new Set(['parsedDateTime'])

export function exportRowsToCsv(rows) {
  if (!rows.length) return ''
  const keys = Object.keys(rows[0]).filter((k) => !CSV_SKIP.has(k))
  const escape = (v) => {
    let s = v
    if (s instanceof Date) s = formatDateTime(s)
    s = String(s ?? '').replace(/"/g, '""')
    return `"${s}"`
  }
  const lines = [keys.join(','), ...rows.map((row) => keys.map((k) => escape(row[k])).join(','))]
  return lines.join('\n')
}

export function downloadTransactionCsv(rows, filename = 'transactions.csv') {
  const csv = exportRowsToCsv(rows)
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function computeSuccessRate(rows, groupCol) {
  const buckets = [...new Set(rows.map((r) => r[groupCol]).filter(Boolean))].sort()

  return buckets.map((bucket) => {
    const slice = rows.filter((r) => r[groupCol] === bucket)
    const { approved, settled, rejected, expired, srDenom } = statusTotals(slice)
    const srCount = approved + settled
    return {
      bucket,
      srCount,
      srRate: srDenom > 0 ? Math.round((srCount / srDenom) * 10000) / 100 : 0,
      rejected,
      expired,
    }
  })
}

export function computeProfileStats(rows) {
  const statuses = rows.map((r) => r.status).filter(Boolean)
  const amounts = rows.map((r) => r.transactionAmount).filter((n) => n != null)
  const dates = rows.map((r) => r.parsedDateTime).filter(Boolean)

  const statusCounts = {}
  for (const s of statuses) statusCounts[s] = (statusCounts[s] || 0) + 1

  const { approved, settled, rejected } = statusTotals(rows)

  return {
    total: rows.length,
    totalAmount: amounts.reduce((a, b) => a + b, 0),
    approved: approved + settled,
    rejected,
    statusCounts,
    dateMin: dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null,
    dateMax: dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null,
    amountStats:
      amounts.length > 0
        ? {
            min: Math.min(...amounts),
            max: Math.max(...amounts),
            mean: amounts.reduce((a, b) => a + b, 0) / amounts.length,
            ...computeAmountPercentiles(rows),
          }
        : null,
  }
}

export function pivotTable(data, indexKey, columnKey, valueKey) {
  const buckets = [...new Set(data.map((d) => d[indexKey]))].sort()
  const cols = [...new Set(data.map((d) => d[columnKey]))].sort()
  const lookup = new Map(data.map((d) => [`${d[indexKey]}|${d[columnKey]}`, d[valueKey]]))
  return {
    buckets,
    cols,
    rows: buckets.map((bucket) => ({
      bucket,
      values: Object.fromEntries(cols.map((c) => [c, lookup.get(`${bucket}|${c}`) ?? 0])),
    })),
  }
}

export function formatDateTime(d) {
  if (!d) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

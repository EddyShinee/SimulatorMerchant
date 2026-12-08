import { findColumn, parseDateTime } from './transactionAnalysis.js'

/** Map Process By codes (HTML .xls export) to Payment Channel names. */
export const PROCESS_BY_CHANNEL = {
  VR: 'VNQR',
  VI: 'Visa',
  MA: 'MasterCard',
  MM: 'MOMO',
  OP: 'ONEPAY',
  AP: 'WebPay',
  SH: 'ShopeePay',
  ZP: 'ZALOPAY',
  VP: 'VNPAY',
  VE: 'VIETTELPAY',
  JC: 'JCB',
  AM: 'AMEX',
}

function cellText(cell) {
  return (cell?.textContent || '').replace(/\u00a0/g, ' ').trim()
}

export function parseNumber(raw) {
  if (raw == null) return null
  const s = String(raw).trim().replace(/,/g, '').replace(/\s/g, '')
  if (!s || s === '-') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** RFC-style CSV parser that respects quoted fields. */
export function parseCsvText(text) {
  const input = String(text || '').replace(/^\uFEFF/, '')
  if (!input.trim()) return { error: 'empty_file', rows: [], headers: [] }

  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    const next = input[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      field = ''
      if (row.some((c) => c.trim())) rows.push(row)
      row = []
    } else if (ch === '\r') {
      // ignore CR; handle CRLF via next \n
    } else {
      field += ch
    }
  }

  if (field.length || row.length) {
    row.push(field)
    if (row.some((c) => c.trim())) rows.push(row)
  }

  if (rows.length < 2) return { error: 'no_data_rows', rows: [], headers: [] }

  const headers = rows[0].map((h) => h.trim())
  const data = rows.slice(1).map((cells) => {
    const obj = {}
    headers.forEach((h, i) => {
      obj[h] = cells[i] ?? ''
    })
    return obj
  })

  return { error: null, rows: data, headers, source: 'csv' }
}

function looksLikeHtmlTable(text) {
  const sample = String(text || '')
    .slice(0, 2000)
    .toLowerCase()
  return sample.includes('<table') || sample.includes('<html') || sample.includes('<head')
}

function rowHasStatusAndDate(cells) {
  const lower = cells.map((c) => c.toLowerCase())
  const hasStatus = lower.some((c) => c === 'status')
  const hasDate = lower.some((c) => c.includes('date') && c.includes('time'))
  return hasStatus && hasDate
}

/** Parse HTML-table exports (portal .xls that is actually HTML). */
export function parseHtmlReportTable(html) {
  const text = typeof html === 'string' ? html : ''
  if (!text.trim()) return { error: 'empty_file', rows: [], headers: [] }

  const doc = new DOMParser().parseFromString(text, 'text/html')
  const table = doc.querySelector('table')
  if (!table) return { error: 'no_table', rows: [], headers: [] }

  const trs = [...table.querySelectorAll('tr')]
  if (trs.length < 2) return { error: 'no_data_rows', rows: [], headers: [] }

  let headerIdx = -1
  let headers = []
  for (let i = 0; i < Math.min(trs.length, 10); i++) {
    const cells = [...trs[i].querySelectorAll('td, th')].map(cellText)
    if (rowHasStatusAndDate(cells)) {
      headerIdx = i
      headers = cells
      break
    }
  }

  if (headerIdx < 0 || !headers.length) {
    return { error: 'missing_columns', rows: [], headers: [] }
  }

  const dataRows = []
  for (let i = headerIdx + 1; i < trs.length; i++) {
    const cells = [...trs[i].querySelectorAll('td, th')].map(cellText)
    if (!cells.some((c) => c.trim())) continue
    if (cells.length === 1 && /transaction list/i.test(cells[0])) continue
    const obj = {}
    headers.forEach((h, idx) => {
      obj[h] = cells[idx] ?? ''
    })
    dataRows.push(obj)
  }

  if (!dataRows.length) return { error: 'no_data_rows', rows: [], headers }

  return { error: null, rows: dataRows, headers, source: 'html-xls' }
}

async function parseBinaryExcel(buffer) {
  const XLSX = await import('xlsx')
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return { error: 'no_table', rows: [], headers: [] }
  const sheet = workbook.Sheets[sheetName]
  const json = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false })
  if (!json.length) return { error: 'no_data_rows', rows: [], headers: [] }
  const headers = Object.keys(json[0])
  return { error: null, rows: json, headers, source: 'xlsx' }
}

function pickAmountCol(columns) {
  return (
    findColumn(columns, 'transaction amount') ||
    findColumn(columns, 'trans amount') ||
    findColumn(columns, 'amount')
  )
}

function pickDateCol(columns) {
  const exact = columns.find((c) => {
    const l = c.toLowerCase().replace(/\s+/g, ' ')
    return l === 'date/time' || l === 'date / time'
  })
  if (exact) return exact
  return findColumn(columns, 'date', 'time') || findColumn(columns, 'date')
}

function pickChannel(row, columns) {
  const paymentChannelCol = findColumn(columns, 'payment channel')
  if (paymentChannelCol) {
    const v = String(row[paymentChannelCol] || '').trim()
    if (v) return v
  }
  const processByCol =
    columns.find((c) => c.toLowerCase() === 'process by') || findColumn(columns, 'process by')
  if (processByCol) {
    const code = String(row[processByCol] || '')
      .trim()
      .toUpperCase()
    if (code) return PROCESS_BY_CHANNEL[code] || code
  }
  const channelCol = findColumn(columns, 'channel code') || findColumn(columns, 'channel')
  if (channelCol) {
    const v = String(row[channelCol] || '').trim()
    if (v) return v
  }
  return null
}

function normalizeDateValue(raw) {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Excel serial date (days since 1899-12-30)
    const epoch = Date.UTC(1899, 11, 30)
    const d = new Date(epoch + raw * 86400000)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return parseDateTime(String(raw ?? ''))
}

/**
 * Normalize portal report rows into the AnalysisDashboard model.
 * @returns {{ error: string|null, rows: object[], headers: string[], meta: object }}
 */
export function normalizeMerchantRows(rows, headers) {
  const columns = headers?.length ? headers : rows[0] ? Object.keys(rows[0]) : []
  if (!columns.length || !rows.length) {
    return { error: 'no_data_rows', rows: [], headers: columns, meta: {} }
  }

  const datetimeCol = pickDateCol(columns)
  const statusCol = columns.find((c) => c.toLowerCase() === 'status') || findColumn(columns, 'status')
  if (!datetimeCol || !statusCol) {
    return { error: 'missing_columns', rows: [], headers: columns, meta: { datetimeCol, statusCol } }
  }

  const amountCol = pickAmountCol(columns)
  const totalAmountCol = findColumn(columns, 'total amount')
  const mdrCol = columns.find((c) => c.toLowerCase() === 'mdr') || findColumn(columns, 'mdr')
  const feesCol =
    columns.find((c) => c.toLowerCase() === 'fees') ||
    findColumn(columns, 'trans fees') ||
    findColumn(columns, 'fees')
  const vatCol = columns.find((c) => c.toLowerCase() === 'vat') || findColumn(columns, 'vat')
  const netCol = findColumn(columns, 'net amount')
  const invoiceCol = findColumn(columns, 'invoice')
  const responseCol =
    findColumn(columns, 'pgw res code') ||
    findColumn(columns, 'response code') ||
    findColumn(columns, 'resp code')
  const responseDescCol =
    findColumn(columns, 'pgw res description') || findColumn(columns, 'res description')
  const groupCol = findColumn(columns, 'user defined 2')
  const cardTypeCol = findColumn(columns, 'card type')
  const countryCol =
    findColumn(columns, 'transaction country') || findColumn(columns, 'system bank country')
  const merchantCol =
    findColumn(columns, 'merchant name') ||
    columns.find((c) => c.toLowerCase() === 'merchant') ||
    findColumn(columns, 'merchant')

  const enriched = []
  for (const row of rows) {
    const parsedDateTime = normalizeDateValue(row[datetimeCol])
    if (!parsedDateTime) continue

    const status = String(row[statusCol] || '').trim()
    const transactionAmount = amountCol ? parseNumber(row[amountCol]) : null
    const totalAmount = totalAmountCol ? parseNumber(row[totalAmountCol]) : null
    const mdr = mdrCol ? parseNumber(row[mdrCol]) : null
    const transFees = feesCol ? parseNumber(row[feesCol]) : null
    // Prefer MDR; fall back to Fees column from HTML export
    const feeAmount = mdr != null ? mdr : transFees
    const vatAmount = vatCol ? parseNumber(row[vatCol]) : null
    const netAmount = netCol ? parseNumber(row[netCol]) : null
    const channel = pickChannel(row, columns)
    const paymentGroup = groupCol ? String(row[groupCol] || '').trim() || null : null
    const cardType = cardTypeCol ? String(row[cardTypeCol] || '').trim() || null : null
    const country = countryCol ? String(row[countryCol] || '').trim() || null : null
    const invoiceNo = invoiceCol ? String(row[invoiceCol] || '').trim() || null : null
    const responseCode = responseCol ? String(row[responseCol] || '').trim() || null : null
    const responseDescription = responseDescCol
      ? String(row[responseDescCol] || '').trim() || null
      : null
    const merchantName = merchantCol ? String(row[merchantCol] || '').trim() || null : null

    enriched.push({
      ...row,
      parsedDateTime,
      status,
      transactionAmount,
      totalAmount,
      feeAmount,
      mdrAmount: mdr,
      transFeesAmount: transFees,
      vatAmount,
      netAmount,
      channel,
      paymentGroup,
      cardType,
      country,
      invoiceNo,
      responseCode,
      responseDescription,
      merchantName,
    })
  }

  if (!enriched.length) {
    return { error: 'no_valid_dates', rows: [], headers: columns, meta: { datetimeCol, statusCol } }
  }

  const merchants = [
    ...new Set(enriched.map((r) => r.merchantName).filter(Boolean)),
  ]
  const dates = enriched.map((r) => r.parsedDateTime.getTime())

  return {
    error: null,
    rows: enriched,
    headers: columns,
    meta: {
      datetimeCol,
      statusCol,
      amountCol,
      rowCount: enriched.length,
      merchantName: merchants.length === 1 ? merchants[0] : merchants.join(', ') || null,
      dateMin: new Date(Math.min(...dates)),
      dateMax: new Date(Math.max(...dates)),
      sourceColumns: columns,
    },
  }
}

/**
 * Parse a File / Blob into normalized transaction rows.
 * @param {File|Blob} file
 */
export async function parseMerchantReportFile(file) {
  if (!file) return { error: 'no_file', rows: [], headers: [], meta: {} }

  const name = (file.name || '').toLowerCase()
  const isCsv = name.endsWith('.csv') || (file.type || '').includes('csv')

  if (isCsv) {
    const text = await file.text()
    const parsed = parseCsvText(text)
    if (parsed.error) return { ...parsed, meta: {} }
    return normalizeMerchantRows(parsed.rows, parsed.headers)
  }

  // Peek as text for HTML-disguised .xls
  const buffer = await file.arrayBuffer()
  const peek = new TextDecoder('utf-8', { fatal: false }).decode(buffer.slice(0, 512))
  if (looksLikeHtmlTable(peek) || name.endsWith('.xls') || name.endsWith('.html')) {
    // For large HTML exports, decode full buffer as text
    const text = new TextDecoder('utf-8', { fatal: false }).decode(buffer)
    if (looksLikeHtmlTable(text)) {
      const parsed = parseHtmlReportTable(text)
      if (parsed.error) return { ...parsed, meta: {} }
      return normalizeMerchantRows(parsed.rows, parsed.headers)
    }
  }

  // Real binary Excel
  try {
    const parsed = await parseBinaryExcel(buffer)
    if (parsed.error) return { ...parsed, meta: {} }
    return normalizeMerchantRows(parsed.rows, parsed.headers)
  } catch (err) {
    return {
      error: 'parse_failed',
      rows: [],
      headers: [],
      meta: { message: err?.message || String(err) },
    }
  }
}

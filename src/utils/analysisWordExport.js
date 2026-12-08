import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'
import { chartNodeToPngBlob } from './chartExport.js'

const THIN = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' }
const BORDERS = { top: THIN, bottom: THIN, left: THIN, right: THIN }
const PAGE_WIDTH = 9360

function slugify(text) {
  return (
    String(text || 'report')
      .normalize('NFKD')
      .replace(/[^\w\s-]+/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 50)
      .toLowerCase() || 'report'
  )
}

function heading1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 280, after: 120 },
    children: [new TextRun({ text: String(text || ''), bold: true })],
  })
}

function heading2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 200, after: 80 },
    children: [new TextRun({ text: String(text || ''), bold: true })],
  })
}

function body(text) {
  return new Paragraph({
    spacing: { after: 80 },
    children: [new TextRun({ text: String(text ?? ''), size: 20 })],
  })
}

function muted(text) {
  return new Paragraph({
    spacing: { after: 80 },
    children: [new TextRun({ text: String(text ?? ''), size: 18, italics: true, color: '64748B' })],
  })
}

function cell(text, { bold = false, width = 4680 } = {}) {
  return new TableCell({
    borders: BORDERS,
    width: { size: width, type: WidthType.DXA },
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text: text == null || text === '' ? '—' : String(text),
            bold,
            size: 18,
          }),
        ],
      }),
    ],
  })
}

function simpleTable(headers, rows) {
  if (!headers?.length) return []
  const colW = Math.floor(PAGE_WIDTH / headers.length)
  const widths = headers.map(() => colW)
  const head = new TableRow({
    children: headers.map((h, i) => cell(h, { bold: true, width: widths[i] })),
  })
  const bodyRows = (rows || []).map(
    (row) =>
      new TableRow({
        children: headers.map((_, i) => cell(row[i], { width: widths[i] })),
      })
  )
  return [
    new Table({
      width: { size: PAGE_WIDTH, type: WidthType.DXA },
      columnWidths: widths,
      rows: [head, ...bodyRows],
    }),
    new Paragraph({ children: [] }),
  ]
}

function kpiTable(items) {
  if (!items?.length) return []
  return simpleTable(
    ['Metric', 'Value'],
    items.map((item) => [item.label, item.value])
  )
}

function pivotToRows(pivot, valueFormat = (v) => v) {
  if (!pivot?.rows?.length) return { headers: [], rows: [] }
  const headers = ['Bucket', ...pivot.cols]
  const rows = pivot.rows.map((row) => [
    row.bucket,
    ...pivot.cols.map((c) => valueFormat(row.values[c])),
  ])
  return { headers, rows }
}

async function blobToUint8Array(blob) {
  const buf = await blob.arrayBuffer()
  return new Uint8Array(buf)
}

function chartParagraphs(images) {
  const out = []
  for (const img of images || []) {
    if (!img?.data?.length) continue
    if (img.title) out.push(heading2(img.title))
    out.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [
          new ImageRun({
            type: 'png',
            data: img.data,
            transformation: {
              width: img.width || 540,
              height: img.height || 320,
            },
          }),
        ],
      })
    )
  }
  return out
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Wait for layout after force-opening sections. */
export async function waitForReportLayout(ms = 500) {
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  await sleep(ms)
}

/** Capture every ChartFrame marked for export (DOM order). */
export async function captureChartImages() {
  const nodes = [...document.querySelectorAll('[data-chart-export]')]
  const images = []
  for (const el of nodes) {
    const title = el.getAttribute('data-chart-title') || ''
    const chapter = el.getAttribute('data-chart-chapter') || ''
    try {
      const blob = await chartNodeToPngBlob(el, { title })
      const data = await blobToUint8Array(blob)
      images.push({ title, chapter, data, width: 540, height: 320 })
    } catch {
      // Skip charts that fail to render (zero size, etc.)
    }
  }
  return images
}

function byChapter(images, chapter) {
  return (images || []).filter((img) => img.chapter === chapter)
}

/**
 * Build and download a full Analysis Word report.
 * @param {object} snapshot
 */
export async function downloadAnalysisWordReport(snapshot) {
  const {
    labels = {},
    meta = {},
    filters = {},
    profile = {},
    conversion = {},
    statusEntries = [],
    amountStats = null,
    pivots = {},
    timeFilters = {},
    channelSr = [],
    paymentGroups = [],
    rejectedInsights = null,
    responseRows = [],
    fees = {},
    cardTypes = [],
    countries = [],
    rawCols = [],
    rawRows = [],
    chartImages = [],
    exportedAt = new Date(),
  } = snapshot

  const children = []

  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
      children: [new TextRun({ text: labels.reportTitle || 'Transaction Analysis Report', bold: true })],
    })
  )
  children.push(muted(`${labels.exportedAt || 'Exported'}: ${exportedAt.toLocaleString()}`))
  children.push(body(`${labels.fileLabel || 'File'}: ${meta.fileName || '—'}`))
  children.push(body(`${labels.merchant || 'Merchant'}: ${meta.merchantName || '—'}`))
  children.push(
    body(
      `${labels.dateRange || 'Date range'}: ${filters.dateFrom || '—'} → ${filters.dateTo || '—'}`
    )
  )
  children.push(
    body(
      `${labels.statusFilter || 'Status'}: ${
        filters.statuses?.length ? filters.statuses.join(', ') : labels.all || 'All'
      }`
    )
  )
  children.push(
    body(
      `${labels.channelFilter || 'Channel'}: ${
        filters.channels?.length ? filters.channels.join(', ') : labels.all || 'All'
      }`
    )
  )
  children.push(body(`${labels.totalTx || 'Total transactions'}: ${profile.total ?? 0}`))

  // Chapter 2 — Summary
  children.push(heading1(labels.chapterSummary || '2. Overview'))
  children.push(heading2(labels.profile || 'Profile'))
  children.push(
    ...kpiTable([
      { label: labels.totalTx || 'Total', value: profile.total },
      { label: labels.totalAmount || 'Total amount', value: profile.totalAmountLabel },
      { label: labels.approved || 'Approved', value: profile.approved },
      { label: labels.rejected || 'Rejected', value: profile.rejected },
    ])
  )
  if (statusEntries.length) {
    children.push(heading2(labels.statusDist || 'Status distribution'))
    children.push(...simpleTable(['Status', 'Count'], statusEntries))
  }
  if (amountStats?.length) {
    children.push(heading2(labels.amountStats || 'Amount stats'))
    children.push(...simpleTable(['Stat', 'Value'], amountStats))
  }
  children.push(heading2(labels.conversion || 'Conversion'))
  children.push(...kpiTable(conversion.kpis || []))
  children.push(...chartParagraphs(byChapter(chartImages, 'summary')))

  // Chapter 3 — Trends
  children.push(heading1(labels.chapterTrends || '3. Trends'))
  children.push(
    muted(
      `${labels.timeFilter || 'Time filter'}: count=${timeFilters.count || '—'}, rate=${timeFilters.rate || '—'}, amount=${timeFilters.amount || '—'}, SR=${timeFilters.sr || '—'}`
    )
  )
  if (pivots.count) {
    children.push(heading2(`${labels.txByStatus || 'Transactions by status'} (${timeFilters.count})`))
    const p = pivotToRows(pivots.count)
    children.push(...simpleTable(p.headers, p.rows))
  }
  if (pivots.rate) {
    children.push(heading2(`${labels.rateByStatus || 'Rate by status'} (${timeFilters.rate})`))
    const p = pivotToRows(pivots.rate, (v) => (v == null ? '—' : `${v}%`))
    children.push(...simpleTable(p.headers, p.rows))
  }
  if (pivots.amount) {
    children.push(heading2(`${labels.amountByStatus || 'Amount by status'} (${timeFilters.amount})`))
    const p = pivotToRows(pivots.amount, (v) =>
      v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString()
    )
    children.push(...simpleTable(p.headers, p.rows))
  }
  children.push(...chartParagraphs(byChapter(chartImages, 'trends')))

  // Chapter 4 — Channels
  children.push(heading1(labels.chapterChannels || '4. Channels'))
  if (channelSr.length) {
    children.push(heading2(labels.channelSr || 'Channel SR'))
    children.push(
      ...simpleTable(
        ['Channel', 'Total', 'SR Rate', 'Decline', 'Expired'],
        channelSr.map((r) => [
          r.channel,
          r.total,
          `${r.srRate}%`,
          `${r.declineRate}%`,
          `${r.expiredRate}%`,
        ])
      )
    )
  }
  if (paymentGroups.length) {
    children.push(heading2(labels.paymentGroup || 'Payment groups'))
    children.push(
      ...simpleTable(
        ['Group', 'Total', 'SR Rate', 'Decline', 'Expired'],
        paymentGroups.map((g) => [
          g.group,
          g.total,
          `${g.srRate}%`,
          `${g.declineRate}%`,
          `${g.expiredRate}%`,
        ])
      )
    )
  }
  children.push(...chartParagraphs(byChapter(chartImages, 'channels')))

  // Chapter 5 — Failures
  children.push(heading1(labels.chapterFailures || '5. Rejections'))
  if (rejectedInsights?.count) {
    children.push(
      ...kpiTable([
        { label: labels.rejectedCount || 'Rejected count', value: rejectedInsights.count },
        { label: labels.rejectedAmount || 'Rejected amount', value: rejectedInsights.amountLabel },
        { label: labels.shareCol || 'Share', value: rejectedInsights.shareLabel },
      ])
    )
    if (rejectedInsights.byReasonAll?.length) {
      children.push(heading2(labels.rejectedReasonTable || 'Rejected reasons'))
      children.push(
        ...simpleTable(
          ['Reason', 'Code', 'Count', 'Share', 'Amount'],
          rejectedInsights.byReasonAll.map((r) => [
            r.reason,
            r.code || '—',
            r.count,
            `${r.share}%`,
            r.amountLabel ?? r.amount,
          ])
        )
      )
    }
    if (rejectedInsights.topByAmount?.length) {
      children.push(heading2(labels.rejectedTopAmount || 'Top rejected by amount'))
      children.push(
        ...simpleTable(
          ['Invoice', 'Channel', 'Amount', 'Reason', 'Time'],
          rejectedInsights.topByAmount.map((r) => [
            r.invoiceNo || '—',
            r.channel || '—',
            r.transactionAmount,
            r.responseDescription || r.responseCode || '—',
            r.timeLabel || '',
          ])
        )
      )
    }
    if (rejectedInsights.byGroupReason?.length) {
      children.push(heading2(labels.rejectedGroupReason || 'Group × reason'))
      children.push(
        ...simpleTable(
          ['Group', 'Reason', 'Count', 'Amount'],
          rejectedInsights.byGroupReason.map((r) => [
            r.group,
            r.reason,
            r.count,
            r.amountLabel ?? r.amount,
          ])
        )
      )
    }
  } else {
    children.push(muted(labels.noRejected || 'No rejected transactions in scope.'))
  }
  if (responseRows.length) {
    children.push(heading2(labels.responseCodes || 'Response codes'))
    children.push(...simpleTable(['Response', 'Count'], responseRows))
  }
  children.push(...chartParagraphs(byChapter(chartImages, 'failures')))

  // Chapter 6 — Economics
  children.push(heading1(labels.chapterEconomics || '6. Fees & mix'))
  if (fees && (fees.mdr != null || fees.net != null)) {
    children.push(heading2(labels.fees || 'Fees'))
    children.push(
      ...kpiTable([
        { label: 'MDR / Fees', value: fees.mdrLabel },
        { label: 'Trans Fees', value: fees.transFeesLabel },
        { label: 'VAT', value: fees.vatLabel },
        { label: 'Net', value: fees.netLabel },
      ])
    )
  }
  if (cardTypes.length) {
    children.push(heading2(labels.cardType || 'Card type'))
    children.push(
      ...simpleTable(
        ['Card type', 'Count'],
        cardTypes.map((r) => [r.cardType, r.count])
      )
    )
  }
  if (countries.length) {
    children.push(heading2(labels.country || 'Country'))
    children.push(
      ...simpleTable(
        ['Country', 'Count'],
        countries.map((r) => [r.country, r.count])
      )
    )
  }
  children.push(...chartParagraphs(byChapter(chartImages, 'economics')))

  // Chapter 7 — Appendix
  children.push(heading1(labels.chapterAppendix || '7. Appendix'))
  children.push(muted(labels.rawDataHint || 'First 100 filtered rows'))
  if (rawCols.length && rawRows.length) {
    children.push(...simpleTable(rawCols, rawRows))
  }

  // Any uncategorized charts
  const known = new Set(['summary', 'trends', 'channels', 'failures', 'economics'])
  const other = (chartImages || []).filter((img) => !known.has(img.chapter))
  if (other.length) {
    children.push(heading1(labels.otherCharts || 'Additional charts'))
    children.push(...chartParagraphs(other))
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 },
          },
        },
        children,
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  const stamp = exportedAt.toISOString().slice(0, 19).replace(/[:T]/g, '-')
  const name = `analysis-${slugify(meta.merchantName || meta.fileName || 'report')}-${stamp}.docx`
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
  return name
}

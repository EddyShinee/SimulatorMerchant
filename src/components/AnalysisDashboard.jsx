import { createContext, useContext, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { CHART_TYPES, TIME_FILTERS } from '../config/analysisConfig.js'
import { useLanguage } from '../context/LanguageContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import {
  addTimeBucket,
  computeConversionMetrics,
  computeFeeBreakdown,
  computeHourlyProfile,
  computeProfileStats,
  computeRejectedInsights,
  computeSuccessRate,
  countByCardType,
  countByCountry,
  countByGroupAndStatus,
  countByResponseCode,
  countByResponseDescription,
  countByTimeAndCategory,
  countByTimeChannelStatus,
  downloadTransactionCsv,
  feeBreakdownOverTime,
  formatDateTime,
  funnelOverTime,
  getRejectedRows,
  pivotTable,
  rateByGroupAndStatus,
  srMetricsByTimeAndCategory,
  successRateByChannel,
  successRateByPaymentGroup,
  sumAmountByChannel,
  sumAmountByGroupAndStatus,
} from '../utils/transactionAnalysis.js'
import StatusTimeChart from './analysis/StatusTimeChart.jsx'
import SingleSeriesChart from './analysis/SingleSeriesChart.jsx'
import FunnelChart from './analysis/FunnelChart.jsx'
import ChannelSrChart from './analysis/ChannelSrChart.jsx'
import CopyTableButton, { MetricsExportBar, TableToolbar } from './analysis/CopyTableButton.jsx'
import { formatPercentLabel } from './analysis/chartLabels.jsx'
import {
  captureChartImages,
  downloadAnalysisWordReport,
  waitForReportLayout,
} from '../utils/analysisWordExport.js'

const ReportExportContext = createContext(false)

function Metric({ label, value }) {
  return (
    <div className="card p-4 text-center">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">{value}</p>
    </div>
  )
}

function RadioGroup({ label, options, value, onChange }) {
  return (
    <div>
      {label && <p className="label">{label}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(opt)}
            className={`rounded-full border px-3 py-1 text-sm font-medium transition ${
              value === opt
                ? 'border-brand-600 bg-brand-600 text-white'
                : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  )
}

function PivotTable({ pivot, valueFormat = (v) => v }) {
  if (!pivot?.rows?.length) return null
  const headers = ['Bucket', ...pivot.cols]
  const copyRows = pivot.rows.map((row) => [
    row.bucket,
    ...pivot.cols.map((c) => valueFormat(row.values[c])),
  ])
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <CopyTableButton headers={headers} rows={copyRows} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700">
              <th className="px-2 py-2 font-semibold">Bucket</th>
              {pivot.cols.map((c) => (
                <th key={c} className="px-2 py-2 font-semibold">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pivot.rows.map((row) => (
              <tr key={row.bucket} className="border-b border-slate-100 dark:border-slate-800">
                <td className="px-2 py-1.5 font-mono">{row.bucket}</td>
                {pivot.cols.map((c) => (
                  <td key={c} className="px-2 py-1.5">
                    {valueFormat(row.values[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Section({ title, children, defaultOpen = true }) {
  const forceOpen = useContext(ReportExportContext)
  const [open, setOpen] = useState(defaultOpen)
  const show = forceOpen || open
  return (
    <div className="card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-slate-800 dark:text-slate-100"
      >
        {title}
        <span className="text-slate-400">{show ? '−' : '+'}</span>
      </button>
      {show ? (
        <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-700">{children}</div>
      ) : null}
    </div>
  )
}

function Chapter({ title, subtitle, children }) {
  return (
    <section className="space-y-4">
      <div className="border-b border-slate-200 pb-2 dark:border-slate-700">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

function toDateInputValue(d) {
  if (!d) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Parse dd/mm/yyyy (preferred) or yyyy-mm-dd. */
function parseDateInput(value, endOfDay = false) {
  if (!value) return null
  const s = String(value).trim()
  let y
  let m
  let d
  let match = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (match) {
    d = Number(match[1])
    m = Number(match[2])
    y = Number(match[3])
  } else {
    match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
    if (!match) return null
    y = Number(match[1])
    m = Number(match[2])
    d = Number(match[3])
  }
  if (!y || !m || !d || m > 12 || d > 31) return null
  const date = endOfDay
    ? new Date(y, m - 1, d, 23, 59, 59, 999)
    : new Date(y, m - 1, d, 0, 0, 0, 0)
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return null
  }
  return date
}

function formatVnd(n) {
  if (n == null || !Number.isFinite(n)) return '—'
  return `${Math.round(n).toLocaleString()} VND`
}

export default function AnalysisDashboard({ rows, meta }) {
  const { t } = useLanguage()
  const toast = useToast()
  const [reportExporting, setReportExporting] = useState(false)
  const [wordBusy, setWordBusy] = useState(false)
  const profileAll = useMemo(() => computeProfileStats(rows), [rows])

  const allStatuses = useMemo(
    () =>
      [...new Set(rows.map((r) => r.status).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [rows]
  )
  const allChannels = useMemo(
    () =>
      [...new Set(rows.map((r) => r.channel).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [rows]
  )

  const [selectedStatuses, setSelectedStatuses] = useState(() => new Set())
  const [selectedChannels, setSelectedChannels] = useState(() => new Set())
  const [dateFrom, setDateFrom] = useState(() => toDateInputValue(profileAll.dateMin))
  const [dateTo, setDateTo] = useState(() => toDateInputValue(profileAll.dateMax))

  const filteredRows = useMemo(() => {
    const from = parseDateInput(dateFrom, false)
    const to = parseDateInput(dateTo, true)
    return rows.filter((r) => {
      if (selectedStatuses.size && !selectedStatuses.has(r.status)) return false
      if (selectedChannels.size && (!r.channel || !selectedChannels.has(r.channel))) return false
      if (from && r.parsedDateTime < from) return false
      if (to && r.parsedDateTime > to) return false
      return true
    })
  }, [rows, selectedStatuses, selectedChannels, dateFrom, dateTo])

  const profile = useMemo(() => computeProfileStats(filteredRows), [filteredRows])
  const conversion = useMemo(() => computeConversionMetrics(filteredRows), [filteredRows])
  const fees = useMemo(() => computeFeeBreakdown(filteredRows), [filteredRows])
  const hourlyData = useMemo(() => computeHourlyProfile(filteredRows), [filteredRows])
  const channelSr = useMemo(() => successRateByChannel(filteredRows), [filteredRows])
  const paymentGroups = useMemo(() => successRateByPaymentGroup(filteredRows), [filteredRows])
  const channelAmount = useMemo(() => sumAmountByChannel(filteredRows), [filteredRows])
  const responseCodes = useMemo(() => countByResponseCode(filteredRows), [filteredRows])
  const responseDescs = useMemo(() => countByResponseDescription(filteredRows), [filteredRows])
  const cardTypes = useMemo(() => countByCardType(filteredRows), [filteredRows])
  const countries = useMemo(() => countByCountry(filteredRows), [filteredRows])

  const [timeCount, setTimeCount] = useState('Month')
  const [chartCount, setChartCount] = useState('Bar')
  const [timeRate, setTimeRate] = useState('Month')
  const [chartRate, setChartRate] = useState('Bar')
  const [timeAmount, setTimeAmount] = useState('Month')
  const [chartAmount, setChartAmount] = useState('Bar')
  const [timeSr, setTimeSr] = useState('Month')
  const [chartSrCount, setChartSrCount] = useState('Line')
  const [chartSrRate, setChartSrRate] = useState('Line')
  const [timeConversion, setTimeConversion] = useState('Month')
  const [chartConversion, setChartConversion] = useState('Bar')
  const [timeChannel, setTimeChannel] = useState('Month')
  const [chartChannel, setChartChannel] = useState('Bar')
  const [timeHourly, setTimeHourly] = useState('Hour')
  const [chartHourly, setChartHourly] = useState('Bar')
  const [timeRejected, setTimeRejected] = useState('Month')
  const [chartRejected, setChartRejected] = useState('Bar')
  const [timeResponse, setTimeResponse] = useState('Month')
  const [chartResponse, setChartResponse] = useState('Bar')
  const [timeFees, setTimeFees] = useState('Month')
  const [chartFees, setChartFees] = useState('Bar')
  const [timeCard, setTimeCard] = useState('Month')
  const [chartCard, setChartCard] = useState('Bar')

  const rejectedInsights = useMemo(
    () => computeRejectedInsights(filteredRows, { timeFilter: timeRejected }),
    [filteredRows, timeRejected]
  )

  const hasStatus = filteredRows.some((r) => r.status)
  const hasAmount = filteredRows.some((r) => r.transactionAmount != null)
  const hasChannel = filteredRows.some((r) => r.channel)
  const hasGroup = paymentGroups.length > 0
  const hasResponse = responseCodes.length > 0 || responseDescs.length > 0
  const hasCardType = cardTypes.length > 0
  const hasCountry = countries.length > 0
  const hasRejected = rejectedInsights.count > 0

  const countData = useMemo(() => {
    const { rows: bucketed, groupCol } = addTimeBucket(filteredRows, timeCount)
    return { data: countByGroupAndStatus(bucketed, groupCol), groupCol }
  }, [filteredRows, timeCount])

  const rateData = useMemo(() => {
    const { rows: bucketed, groupCol } = addTimeBucket(filteredRows, timeRate)
    return rateByGroupAndStatus(bucketed, groupCol)
  }, [filteredRows, timeRate])

  const amountData = useMemo(() => {
    const { rows: bucketed, groupCol } = addTimeBucket(filteredRows, timeAmount)
    return sumAmountByGroupAndStatus(bucketed, groupCol)
  }, [filteredRows, timeAmount])

  const srData = useMemo(() => {
    const { rows: bucketed, groupCol } = addTimeBucket(filteredRows, timeSr)
    return computeSuccessRate(bucketed, groupCol)
  }, [filteredRows, timeSr])

  const feeChartData = useMemo(
    () => [
      { label: 'MDR / Fees', totalAmount: fees.mdr },
      { label: 'Trans Fees', totalAmount: fees.transFees },
      { label: 'VAT', totalAmount: fees.vat },
      { label: 'Net Amount', totalAmount: fees.net },
    ],
    [fees]
  )

  const funnelTimeData = useMemo(
    () => funnelOverTime(filteredRows, timeConversion),
    [filteredRows, timeConversion]
  )

  const channelOverTime = useMemo(
    () => countByTimeAndCategory(filteredRows, timeChannel, 'channel', { topN: 8, otherLabel: 'Other' }),
    [filteredRows, timeChannel]
  )
  const channelStatusByTime = useMemo(
    () => countByTimeChannelStatus(filteredRows, timeChannel, { topPairs: 12 }),
    [filteredRows, timeChannel]
  )
  const channelStatusOverTime = useMemo(
    () => countByTimeAndCategory(filteredRows, timeChannel, 'status', { topN: 10 }),
    [filteredRows, timeChannel]
  )
  const channelSrOverTime = useMemo(
    () => srMetricsByTimeAndCategory(filteredRows, timeChannel, 'channel', { topN: 8, metric: 'srRate' }),
    [filteredRows, timeChannel]
  )
  const channelDeclineOverTime = useMemo(
    () =>
      srMetricsByTimeAndCategory(filteredRows, timeChannel, 'channel', {
        topN: 8,
        metric: 'declineRate',
      }),
    [filteredRows, timeChannel]
  )
  const paymentGroupOverTime = useMemo(
    () =>
      countByTimeAndCategory(filteredRows, timeChannel, 'paymentGroup', {
        topN: 8,
        otherLabel: 'Other',
      }),
    [filteredRows, timeChannel]
  )
  const paymentGroupSrOverTime = useMemo(
    () =>
      srMetricsByTimeAndCategory(filteredRows, timeChannel, 'paymentGroup', {
        topN: 8,
        metric: 'srRate',
      }),
    [filteredRows, timeChannel]
  )
  const channelAmountOverTime = useMemo(() => {
    const { rows: bucketed, groupCol } = addTimeBucket(filteredRows, timeChannel)
    const topChannels = new Set(
      [...new Set(bucketed.map((r) => r.channel).filter(Boolean))]
        .map((ch) => ({
          ch,
          n: bucketed.filter((r) => r.channel === ch).length,
        }))
        .sort((a, b) => b.n - a.n)
        .slice(0, 8)
        .map((x) => x.ch)
    )
    return sumAmountByGroupAndStatus(
      bucketed
        .filter((r) => r.channel && topChannels.has(r.channel))
        .map((r) => ({ ...r, status: r.channel })),
      groupCol
    ).map((d) => ({ ...d, count: d.totalAmount }))
  }, [filteredRows, timeChannel])

  const hourlyTrendData = useMemo(() => {
    if (timeHourly === 'Hour') return null
    const { rows: bucketed, groupCol } = addTimeBucket(filteredRows, timeHourly)
    return computeSuccessRate(bucketed, groupCol)
  }, [filteredRows, timeHourly])

  const responseOverTime = useMemo(
    () =>
      countByTimeAndCategory(filteredRows, timeResponse, 'responseDescription', {
        topN: 8,
        otherLabel: 'Other',
      }),
    [filteredRows, timeResponse]
  )
  const responseCodeOverTime = useMemo(
    () =>
      countByTimeAndCategory(filteredRows, timeResponse, 'responseCode', {
        topN: 8,
        otherLabel: 'Other',
      }),
    [filteredRows, timeResponse]
  )
  const rejectedCodeOverTime = useMemo(
    () =>
      countByTimeAndCategory(getRejectedRows(filteredRows), timeRejected, 'responseCode', {
        topN: 8,
        otherLabel: 'Other',
      }),
    [filteredRows, timeRejected]
  )
  const rejectedChannelPairOverTime = useMemo(
    () =>
      countByTimeAndCategory(
        getRejectedRows(filteredRows).map((r) => ({
          ...r,
          channelReason: `${r.channel || '—'} · ${r.responseDescription || r.responseCode || 'Unknown'}`,
        })),
        timeRejected,
        'channelReason',
        { topN: 8, otherLabel: 'Other' }
      ),
    [filteredRows, timeRejected]
  )
  const feesOverTime = useMemo(
    () => feeBreakdownOverTime(filteredRows, timeFees),
    [filteredRows, timeFees]
  )
  const cardOverTime = useMemo(
    () => countByTimeAndCategory(filteredRows, timeCard, 'cardType', { topN: 8, otherLabel: 'Other' }),
    [filteredRows, timeCard]
  )
  const countryOverTime = useMemo(
    () => countByTimeAndCategory(filteredRows, timeCard, 'country', { topN: 10, otherLabel: 'Other' }),
    [filteredRows, timeCard]
  )

  const statusEntries = Object.entries(profile.statusCounts).sort((a, b) => b[1] - a[1])

  const toggleInSet = (setter, value) => {
    setter((prev) => {
      const next = new Set(prev)
      if (next.has(value)) next.delete(value)
      else next.add(value)
      return next
    })
  }

  const resetFilters = () => {
    setSelectedStatuses(new Set())
    setSelectedChannels(new Set())
    setDateFrom(toDateInputValue(profileAll.dateMin))
    setDateTo(toDateInputValue(profileAll.dateMax))
  }

  const handleExportWord = async () => {
    setWordBusy(true)
    try {
      // Force-open collapsed sections and commit DOM before capturing charts
      flushSync(() => setReportExporting(true))
      await waitForReportLayout(700)
      const chartImages = await captureChartImages()
      const amountStatsRows = profile.amountStats
        ? [
            ['Min', profile.amountStats.min],
            ['Max', profile.amountStats.max],
            ['Mean', Math.round(profile.amountStats.mean)],
            ['P50', Math.round(profile.amountStats.p50)],
            ['P90', Math.round(profile.amountStats.p90)],
            ['P99', Math.round(profile.amountStats.p99)],
          ]
        : []
      const conversionKpis = [
        { label: t('analysis.insights.srRate'), value: formatPercentLabel(conversion.srRate) },
        {
          label: t('analysis.insights.declineRate'),
          value: formatPercentLabel(conversion.declineRate),
        },
        {
          label: t('analysis.insights.expiredRate'),
          value: formatPercentLabel(conversion.expiredRate),
        },
        { label: t('analysis.insights.refundCount'), value: conversion.refund },
      ]
      if (hasAmount) {
        conversionKpis.push(
          {
            label: t('analysis.insights.successAmount'),
            value: formatVnd(conversion.successAmount),
          },
          { label: t('analysis.insights.lostAmount'), value: formatVnd(conversion.lostAmount) },
          {
            label: t('analysis.insights.refundAmount'),
            value: formatVnd(conversion.refundAmount),
          },
          { label: t('analysis.insights.feeTotal'), value: formatVnd(conversion.feeAmount) },
          { label: t('analysis.insights.netAmount'), value: formatVnd(conversion.netAmount) }
        )
      }

      await downloadAnalysisWordReport({
        labels: {
          reportTitle: t('analysis.insights.wordReportTitle'),
          exportedAt: t('analysis.insights.exportedAt'),
          fileLabel: t('analysis.insights.fileLabel'),
          merchant: t('analysis.insights.merchant'),
          dateRange: t('analysis.insights.dateRange'),
          statusFilter: t('analysis.insights.filterStatus'),
          channelFilter: t('analysis.insights.channelCol'),
          all: t('analysis.insights.all'),
          totalTx: t('analysis.insights.totalTx'),
          chapterSummary: t('analysis.insights.chapterSummary'),
          chapterTrends: t('analysis.insights.chapterTrends'),
          chapterChannels: t('analysis.insights.chapterChannels'),
          chapterFailures: t('analysis.insights.chapterFailures'),
          chapterEconomics: t('analysis.insights.chapterEconomics'),
          profile: t('analysis.insights.profile'),
          totalAmount: t('analysis.insights.totalAmount'),
          approved: t('analysis.insights.approved'),
          rejected: t('analysis.insights.rejected'),
          statusDist: t('analysis.insights.statusDist'),
          amountStats: t('analysis.insights.amountStats'),
          conversion: t('analysis.insights.conversion'),
          timeFilter: t('analysis.insights.timeFilter'),
          txByStatus: t('analysis.insights.txByStatus'),
          rateByStatus: t('analysis.insights.rateByStatus'),
          amountByStatus: t('analysis.insights.amountByStatus'),
          channelSr: t('analysis.insights.channelSr'),
          paymentGroup: t('analysis.insights.paymentGroup'),
          rejectedCount: t('analysis.insights.rejectedCount'),
          rejectedAmount: t('analysis.insights.rejectedAmount'),
          shareCol: t('analysis.insights.shareCol'),
          rejectedReasonTable: t('analysis.insights.rejectedReasonTable'),
          rejectedTopAmount: t('analysis.insights.rejectedTopAmount'),
          rejectedGroupReason: t('analysis.insights.rejectedGroupReason'),
          responseCodes: t('analysis.insights.responseCodes'),
          fees: t('analysis.insights.fees'),
          cardType: t('analysis.insights.cardType'),
          country: t('analysis.insights.country'),
          noRejected: t('analysis.insights.noRejected'),
          otherCharts: t('analysis.insights.otherCharts'),
        },
        meta,
        filters: {
          dateFrom,
          dateTo,
          statuses: [...selectedStatuses],
          channels: [...selectedChannels],
        },
        profile: {
          total: profile.total,
          totalAmountLabel: hasAmount ? formatVnd(profile.totalAmount) : 'N/A',
          approved: hasStatus ? profile.approved : 'N/A',
          rejected: hasStatus ? profile.rejected : 'N/A',
        },
        conversion: { kpis: conversionKpis },
        statusEntries,
        amountStats: amountStatsRows,
        pivots: {
          count: hasStatus ? pivotTable(countData.data, 'bucket', 'status', 'count') : null,
          rate: hasStatus ? pivotTable(rateData, 'bucket', 'status', 'rate') : null,
          amount: hasAmount ? pivotTable(amountData, 'bucket', 'status', 'totalAmount') : null,
        },
        timeFilters: {
          count: timeCount,
          rate: timeRate,
          amount: timeAmount,
          sr: timeSr,
          conversion: timeConversion,
          channel: timeChannel,
          hourly: timeHourly,
          rejected: timeRejected,
          response: timeResponse,
          fees: timeFees,
          card: timeCard,
        },
        channelSr,
        paymentGroups,
        rejectedInsights: hasRejected
          ? {
              count: rejectedInsights.count,
              amountLabel: formatVnd(rejectedInsights.totalAmount),
              shareLabel: formatPercentLabel(rejectedInsights.rejectRate),
              byReasonAll: (rejectedInsights.byReasonAll || []).map((r) => ({
                ...r,
                amountLabel: formatVnd(r.amount),
              })),
              topByAmount: (rejectedInsights.topByAmount || []).map((r) => ({
                ...r,
                timeLabel: formatDateTime(r.parsedDateTime),
              })),
              byGroupReason: (rejectedInsights.byGroupReason || []).map((r) => ({
                ...r,
                amountLabel: formatVnd(r.amount),
              })),
            }
          : null,
        responseRows: (responseDescs.length ? responseDescs : responseCodes).map((row) => [
          row.description || row.code,
          row.count,
        ]),
        fees: {
          mdrLabel: formatVnd(fees.mdr),
          transFeesLabel: formatVnd(fees.transFees),
          vatLabel: formatVnd(fees.vat),
          netLabel: formatVnd(fees.net),
          mdr: fees.mdr,
          net: fees.net,
        },
        cardTypes,
        countries,
        chartImages,
      })
      toast.success(t('analysis.insights.wordExported'))
    } catch (err) {
      toast.error(err?.message || t('analysis.insights.wordExportFailed'))
    } finally {
      setReportExporting(false)
      setWordBusy(false)
    }
  }

  return (
    <ReportExportContext.Provider value={reportExporting}>
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="form-grid-3 flex-1">
          <Metric label={t('analysis.insights.totalTx')} value={profile.total} />
          <Metric
            label={t('analysis.insights.fileLabel')}
            value={meta.fileName || '—'}
          />
          <Metric
            label={t('analysis.insights.merchant')}
            value={meta.merchantName || '—'}
          />
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportWord}
            disabled={wordBusy}
            className="btn-primary shrink-0"
          >
            {wordBusy ? '…' : `📄 ${t('analysis.insights.exportWord')}`}
          </button>
          <button
            type="button"
            onClick={() => downloadTransactionCsv(filteredRows)}
            className="btn-secondary shrink-0"
          >
            ⬇ {t('analysis.insights.exportCsv')}
          </button>
        </div>
      </div>


      <Chapter
        title={t('analysis.insights.chapterContext')}
        subtitle={t('analysis.insights.chapterContextSub')}
      >
      <Section title={`🔎 ${t('analysis.insights.filters')}`}>
        <div className="grid gap-4 lg:grid-cols-3">
          <div>
            <label className="label">{t('analysis.insights.dateFrom')}</label>
            <input
              type="text"
              inputMode="numeric"
              className="input font-mono text-sm"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              placeholder="dd/mm/yyyy"
              autoComplete="off"
            />
          </div>
          <div>
            <label className="label">{t('analysis.insights.dateTo')}</label>
            <input
              type="text"
              inputMode="numeric"
              className="input font-mono text-sm"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              placeholder="dd/mm/yyyy"
              autoComplete="off"
            />
          </div>
          <div className="flex items-end">
            <button type="button" className="btn-secondary w-full" onClick={resetFilters}>
              {t('analysis.insights.resetFilters')}
            </button>
          </div>
        </div>

        {allStatuses.length > 0 && (
          <div className="mt-4">
            <p className="label">{t('analysis.insights.filterStatus')}</p>
            <div className="flex flex-wrap gap-2">
              {allStatuses.map((status) => {
                const active = selectedStatuses.size === 0 || selectedStatuses.has(status)
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => toggleInSet(setSelectedStatuses, status)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${
                      selectedStatuses.has(status)
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : active
                          ? 'border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-800'
                          : 'border-slate-200 bg-slate-50 text-slate-400'
                    }`}
                  >
                    {status}
                  </button>
                )
              })}
            </div>
            <p className="mt-1 text-xs text-slate-400">{t('analysis.insights.filterHint')}</p>
          </div>
        )}

        {allChannels.length > 0 && (
          <div className="mt-4">
            <p className="label">{t('analysis.insights.filterChannel')}</p>
            <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
              {allChannels.map((channel) => (
                <button
                  key={channel}
                  type="button"
                  onClick={() => toggleInSet(setSelectedChannels, channel)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    selectedChannels.has(channel)
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-800'
                  }`}
                >
                  {channel}
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="mt-3 text-xs text-slate-500">
          {t('analysis.insights.filteredCount', {
            visible: filteredRows.length,
            total: rows.length,
          })}
        </p>
      </Section>

      </Chapter>

      <Chapter
        title={t('analysis.insights.chapterSummary')}
        subtitle={t('analysis.insights.chapterSummarySub')}
      >
      <Section title={`📋 ${t('analysis.insights.profile')}`}>
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label={t('analysis.insights.totalTx')} value={profile.total} />
          <Metric
            label={t('analysis.insights.totalAmount')}
            value={hasAmount ? formatVnd(profile.totalAmount) : 'N/A'}
          />
          <Metric label={t('analysis.insights.approved')} value={hasStatus ? profile.approved : 'N/A'} />
          <Metric label={t('analysis.insights.rejected')} value={hasStatus ? profile.rejected : 'N/A'} />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            {hasStatus ? (
              <TableToolbar
                title={t('analysis.insights.statusDist')}
                headers={['Status', 'Count']}
                rows={statusEntries.map(([status, count]) => [status, count])}
              >
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th className="py-1 text-left">Status</th>
                      <th className="py-1 text-right">Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statusEntries.map(([status, count]) => (
                      <tr key={status} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="py-1">{status}</td>
                        <td className="py-1 text-right">{count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableToolbar>
            ) : (
              <>
                <h4 className="mb-2 text-sm font-semibold">{t('analysis.insights.statusDist')}</h4>
                <p className="text-sm text-slate-400">{t('analysis.insights.noStatus')}</p>
              </>
            )}
          </div>
          <div>
            {profile.amountStats ? (
              <TableToolbar
                title={t('analysis.insights.amountStats')}
                headers={['Stat', 'Value']}
                rows={[
                  ['Min', profile.amountStats.min],
                  ['Max', profile.amountStats.max],
                  ['Mean', Math.round(profile.amountStats.mean)],
                  ['P50', Math.round(profile.amountStats.p50)],
                  ['P90', Math.round(profile.amountStats.p90)],
                  ['P99', Math.round(profile.amountStats.p99)],
                ]}
              >
                <table className="w-full text-xs">
                  <tbody>
                    {[
                      ['Min', profile.amountStats.min],
                      ['Max', profile.amountStats.max],
                      ['Mean', Math.round(profile.amountStats.mean)],
                      ['P50', Math.round(profile.amountStats.p50)],
                      ['P90', Math.round(profile.amountStats.p90)],
                      ['P99', Math.round(profile.amountStats.p99)],
                    ].map(([label, value]) => (
                      <tr key={label}>
                        <td className="py-1">{label}</td>
                        <td className="py-1 text-right">{Number(value).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableToolbar>
            ) : (
              <>
                <h4 className="mb-2 text-sm font-semibold">{t('analysis.insights.amountStats')}</h4>
                <p className="text-sm text-slate-400">{t('analysis.insights.noAmount')}</p>
              </>
            )}
          </div>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800">
            📅 From: {formatDateTime(profile.dateMin)}
          </p>
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800">
            📅 To: {formatDateTime(profile.dateMax)}
          </p>
        </div>
      </Section>

      {hasStatus && (
        <Section title={`🎯 ${t('analysis.insights.conversion')}`}>
          <MetricsExportBar
            title={t('analysis.insights.conversion')}
            items={[
              { label: t('analysis.insights.srRate'), value: formatPercentLabel(conversion.srRate) },
              {
                label: t('analysis.insights.declineRate'),
                value: formatPercentLabel(conversion.declineRate),
              },
              {
                label: t('analysis.insights.expiredRate'),
                value: formatPercentLabel(conversion.expiredRate),
              },
              { label: t('analysis.insights.refundCount'), value: conversion.refund },
              ...(hasAmount
                ? [
                    {
                      label: t('analysis.insights.successAmount'),
                      value: formatVnd(conversion.successAmount),
                    },
                    {
                      label: t('analysis.insights.lostAmount'),
                      value: formatVnd(conversion.lostAmount),
                    },
                    {
                      label: t('analysis.insights.refundAmount'),
                      value: formatVnd(conversion.refundAmount),
                    },
                    {
                      label: t('analysis.insights.feeTotal'),
                      value: formatVnd(conversion.feeAmount),
                    },
                    {
                      label: t('analysis.insights.netAmount'),
                      value: formatVnd(conversion.netAmount),
                    },
                  ]
                : []),
            ]}
          />
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label={t('analysis.insights.srRate')}
              value={formatPercentLabel(conversion.srRate)}
            />
            <Metric
              label={t('analysis.insights.declineRate')}
              value={formatPercentLabel(conversion.declineRate)}
            />
            <Metric
              label={t('analysis.insights.expiredRate')}
              value={formatPercentLabel(conversion.expiredRate)}
            />
            <Metric label={t('analysis.insights.refundCount')} value={conversion.refund} />
            {hasAmount && (
              <>
                <Metric
                  label={t('analysis.insights.successAmount')}
                  value={formatVnd(conversion.successAmount)}
                />
                <Metric
                  label={t('analysis.insights.lostAmount')}
                  value={formatVnd(conversion.lostAmount)}
                />
                <Metric
                  label={t('analysis.insights.refundAmount')}
                  value={formatVnd(conversion.refundAmount)}
                />
                <Metric label={t('analysis.insights.feeTotal')} value={formatVnd(conversion.feeAmount)} />
                <Metric label={t('analysis.insights.netAmount')} value={formatVnd(conversion.netAmount)} />
              </>
            )}
          </div>
          <div className="mb-4 space-y-3">
            <RadioGroup
              label={t('analysis.insights.timeFilter')}
              options={TIME_FILTERS}
              value={timeConversion}
              onChange={setTimeConversion}
            />
            <RadioGroup
              label={t('analysis.insights.chartType')}
              options={CHART_TYPES}
              value={chartConversion}
              onChange={setChartConversion}
            />
          </div>
          <StatusTimeChart
            data={funnelTimeData}
            chartType={chartConversion}
            stacked
            title={t('analysis.insights.funnelOverTime')}
            xAxisLabel={t('analysis.insights.timeAxis')}
            yAxisLabel={t('analysis.insights.countAxis')}
            exportChapter="summary"
          />
          <div className="mt-6">
            <FunnelChart data={conversion.funnel} title={t('analysis.insights.funnel')} exportChapter="summary" />
          </div>
        </Section>
      )}

      </Chapter>

      <Chapter
        title={t('analysis.insights.chapterTrends')}
        subtitle={t('analysis.insights.chapterTrendsSub')}
      >
      {hasStatus && (
        <>
          <Section title={`📈 ${t('analysis.insights.txByStatus')}`}>
            <div className="mb-4 space-y-3">
              <RadioGroup
                label={t('analysis.insights.timeFilter')}
                options={TIME_FILTERS}
                value={timeCount}
                onChange={setTimeCount}
              />
              <RadioGroup
                label={t('analysis.insights.chartType')}
                options={CHART_TYPES}
                value={chartCount}
                onChange={setChartCount}
              />
            </div>
            <StatusTimeChart
              title={t('analysis.insights.txByStatus')}
              data={countData.data}
              chartType={chartCount}
              valueKey="count"
              xAxisLabel={t('analysis.insights.timeAxis')}
              yAxisLabel={t('analysis.insights.countAxis')}
             exportChapter="trends"  />
            <details className="mt-4">
              <summary className="cursor-pointer text-sm text-brand-600">
                {t('analysis.insights.viewTable')}
              </summary>
              <div className="mt-2">
                <PivotTable pivot={pivotTable(countData.data, 'bucket', 'status', 'count')} />
              </div>
            </details>
          </Section>

          <Section title={`📊 ${t('analysis.insights.rateByStatus')}`} defaultOpen={false}>
            <div className="mb-4 space-y-3">
              <RadioGroup
                label={t('analysis.insights.timeFilter')}
                options={TIME_FILTERS}
                value={timeRate}
                onChange={setTimeRate}
              />
              <RadioGroup
                label={t('analysis.insights.chartType')}
                options={CHART_TYPES}
                value={chartRate}
                onChange={setChartRate}
              />
            </div>
            <StatusTimeChart
              title={t('analysis.insights.rateByStatus')}
              data={rateData}
              chartType={chartRate}
              valueKey="rate"
              stacked
              yMax={100}
              valueFormatter={(v) => formatPercentLabel(v)}
              xAxisLabel={t('analysis.insights.timeAxis')}
              yAxisLabel={t('analysis.insights.rateAxis')}
              exportChapter="trends"
            />
            <details className="mt-4">
              <summary className="cursor-pointer text-sm text-brand-600">
                {t('analysis.insights.viewTable')}
              </summary>
              <div className="mt-2">
                <PivotTable
                  pivot={pivotTable(rateData, 'bucket', 'status', 'rate')}
                  valueFormat={(v) => formatPercentLabel(v)}
                />
              </div>
            </details>
          </Section>
        </>
      )}

      {hasStatus && hasAmount && (
        <Section title={`💰 ${t('analysis.insights.amountByStatus')}`}>
          <div className="mb-4 space-y-3">
            <RadioGroup
              label={t('analysis.insights.timeFilter')}
              options={TIME_FILTERS}
              value={timeAmount}
              onChange={setTimeAmount}
            />
            <RadioGroup
              label={t('analysis.insights.chartType')}
              options={CHART_TYPES}
              value={chartAmount}
              onChange={setChartAmount}
            />
          </div>
          <StatusTimeChart
              title={t('analysis.insights.amountByStatus')}
            data={amountData.map((d) => ({ ...d, count: d.totalAmount }))}
            chartType={chartAmount}
            valueKey="count"
            valueFormatter={(v) => formatVnd(v)}
            xAxisLabel={t('analysis.insights.timeAxis')}
            yAxisLabel={t('analysis.insights.amount')}
             exportChapter="trends"  />
          <div className="mt-4 form-grid-3">
            <Metric
              label={t('analysis.insights.totalAmountAll')}
              value={formatVnd(amountData.reduce((s, d) => s + d.totalAmount, 0))}
            />
            <Metric
              label={t('analysis.insights.totalAmountApproved')}
              value={formatVnd(
                amountData
                  .filter((d) => d.status === 'Approved')
                  .reduce((s, d) => s + d.totalAmount, 0)
              )}
            />
            <Metric
              label={t('analysis.insights.totalAmountSettled')}
              value={formatVnd(
                amountData
                  .filter((d) => d.status === 'Settled')
                  .reduce((s, d) => s + d.totalAmount, 0)
              )}
            />
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-brand-600">
              {t('analysis.insights.viewTable')}
            </summary>
            <div className="mt-2">
              <PivotTable
                pivot={pivotTable(amountData, 'bucket', 'status', 'totalAmount')}
                valueFormat={(v) => Number(v).toLocaleString()}
              />
            </div>
          </details>
        </Section>
      )}

      {hasStatus && (
        <Section title={`✅ ${t('analysis.insights.successRate')}`} defaultOpen={false}>
          <div className="mb-4">
            <RadioGroup
              label={t('analysis.insights.timeFilter')}
              options={TIME_FILTERS}
              value={timeSr}
              onChange={setTimeSr}
            />
          </div>
          <div className="space-y-6">
            <div>
              <RadioGroup
                label={t('analysis.insights.chartTypeSrCount')}
                options={['Line', 'Area', 'Bar']}
                value={chartSrCount}
                onChange={setChartSrCount}
              />
              <SingleSeriesChart
                data={srData}
                yKey="srCount"
                chartType={chartSrCount}
                title={t('analysis.insights.srCountTitle')}
                color="#2E86AB"
                seriesName={t('analysis.insights.srCountTitle')}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.countAxis')}
             exportChapter="trends" />
            </div>
            <div>
              <RadioGroup
                label={t('analysis.insights.chartTypeSrRate')}
                options={['Line', 'Area', 'Bar']}
                value={chartSrRate}
                onChange={setChartSrRate}
              />
              <SingleSeriesChart
                data={srData}
                yKey="srRate"
                chartType={chartSrRate}
                title={t('analysis.insights.srRateTitle')}
                color="#F77F00"
                yMax={100}
                valueFormatter={(v) => formatPercentLabel(v)}
                seriesName={t('analysis.insights.srRate')}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.srRate')}
                exportChapter="trends"
              />
            </div>
          </div>
        </Section>
      )}

      </Chapter>

      <Chapter
        title={t('analysis.insights.chapterChannels')}
        subtitle={t('analysis.insights.chapterChannelsSub')}
      >
      {hasChannel && hasStatus && (
        <Section title={`📡 ${t('analysis.insights.channel')}`}>
          <div className="mb-4 space-y-3">
            <RadioGroup
              label={t('analysis.insights.timeFilter')}
              options={TIME_FILTERS}
              value={timeChannel}
              onChange={setTimeChannel}
            />
            <RadioGroup
              label={t('analysis.insights.chartType')}
              options={CHART_TYPES}
              value={chartChannel}
              onChange={setChartChannel}
            />
          </div>
          <div className="space-y-6">
            <StatusTimeChart
              data={channelOverTime}
              chartType={chartChannel}
              stacked
              title={t('analysis.insights.channelOverTime')}
              xAxisLabel={t('analysis.insights.timeAxis')}
              yAxisLabel={t('analysis.insights.countAxis')}
              exportChapter="channels"
            />
            {channelStatusByTime.length > 0 && (
              <StatusTimeChart
                data={channelStatusByTime}
                chartType={chartChannel}
                stacked
                title={t('analysis.insights.channelCountOverTime')}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.countAxis')}
                exportChapter="channels"
              />
            )}
            <ChannelSrChart
              data={channelSr}
              title={t('analysis.insights.channelSr')}
              exportChapter="channels"
            />
            <StatusTimeChart
              data={channelSrOverTime}
              chartType={chartChannel}
              title={t('analysis.insights.channelSrOverTime')}
              valueKey="rate"
              yMax={100}
              valueFormatter={(v) => formatPercentLabel(v)}
              xAxisLabel={t('analysis.insights.timeAxis')}
              yAxisLabel={t('analysis.insights.srRate')}
              exportChapter="channels"
            />
            <StatusTimeChart
              data={channelDeclineOverTime}
              chartType={chartChannel}
              title={t('analysis.insights.channelDeclineOverTime')}
              valueKey="rate"
              yMax={100}
              valueFormatter={(v) => formatPercentLabel(v)}
              xAxisLabel={t('analysis.insights.timeAxis')}
              yAxisLabel={t('analysis.insights.declineRate')}
              exportChapter="channels"
            />
            <StatusTimeChart
              data={channelStatusOverTime}
              chartType={chartChannel}
              stacked
              title={t('analysis.insights.channelStatusOverTime')}
              xAxisLabel={t('analysis.insights.timeAxis')}
              yAxisLabel={t('analysis.insights.countAxis')}
              exportChapter="channels"
            />
            {hasAmount && channelAmountOverTime.length > 0 && (
              <StatusTimeChart
                data={channelAmountOverTime}
                chartType={chartChannel}
                stacked
                title={t('analysis.insights.channelAmountOverTime')}
                valueFormatter={(v) => formatVnd(v)}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.amount')}
                exportChapter="channels"
              />
            )}
            {hasGroup && (
              <>
                <StatusTimeChart
                  data={paymentGroupOverTime}
                  chartType={chartChannel}
                  stacked
                  title={t('analysis.insights.paymentGroupOverTime')}
                  xAxisLabel={t('analysis.insights.timeAxis')}
                  yAxisLabel={t('analysis.insights.countAxis')}
                  exportChapter="channels"
                />
                <StatusTimeChart
                  data={paymentGroupSrOverTime}
                  chartType={chartChannel}
                  title={t('analysis.insights.paymentGroupSrOverTime')}
                  valueKey="rate"
                  yMax={100}
                  valueFormatter={(v) => formatPercentLabel(v)}
                  xAxisLabel={t('analysis.insights.timeAxis')}
                  yAxisLabel={t('analysis.insights.srRate')}
                  exportChapter="channels"
                />
              </>
            )}
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-brand-600">
              {t('analysis.insights.viewChannelTable')}
            </summary>
            <div className="mt-2 space-y-4">
              <TableToolbar
                title={t('analysis.insights.channelSr')}
                headers={[
                  t('analysis.insights.channelCol'),
                  'Total',
                  'SR Rate',
                  'Decline',
                  'Expired',
                ]}
                rows={channelSr.map((row) => [
                  row.channel,
                  row.total,
                  formatPercentLabel(row.srRate),
                  formatPercentLabel(row.declineRate),
                  formatPercentLabel(row.expiredRate),
                ])}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className="px-2 py-1 text-left">{t('analysis.insights.channelCol')}</th>
                        <th className="px-2 py-1 text-right">Total</th>
                        <th className="px-2 py-1 text-right">SR Rate</th>
                        <th className="px-2 py-1 text-right">Decline</th>
                        <th className="px-2 py-1 text-right">Expired</th>
                      </tr>
                    </thead>
                    <tbody>
                      {channelSr.map((row) => (
                        <tr key={row.channel} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="px-2 py-1 font-mono">{row.channel}</td>
                          <td className="px-2 py-1 text-right">{row.total}</td>
                          <td className="px-2 py-1 text-right">{formatPercentLabel(row.srRate)}</td>
                          <td className="px-2 py-1 text-right">
                            {formatPercentLabel(row.declineRate)}
                          </td>
                          <td className="px-2 py-1 text-right">
                            {formatPercentLabel(row.expiredRate)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </TableToolbar>
              {hasAmount && channelAmount.length > 0 && (
                <TableToolbar
                  title={t('analysis.insights.channelAmount')}
                  headers={[t('analysis.insights.channelCol'), t('analysis.insights.amount')]}
                  rows={channelAmount.map((row) => [row.channel, formatVnd(row.totalAmount)])}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700">
                          <th className="px-2 py-1 text-left">{t('analysis.insights.channelCol')}</th>
                          <th className="px-2 py-1 text-right">{t('analysis.insights.amount')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {channelAmount.map((row) => (
                          <tr key={row.channel} className="border-b border-slate-100 dark:border-slate-800">
                            <td className="px-2 py-1 font-mono">{row.channel}</td>
                            <td className="px-2 py-1 text-right">{formatVnd(row.totalAmount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </TableToolbar>
              )}
              {hasGroup && (
                <TableToolbar
                  title={t('analysis.insights.paymentGroup')}
                  headers={[
                    t('analysis.insights.paymentGroupAxis'),
                    'Total',
                    'SR Rate',
                    'Decline',
                  ]}
                  rows={paymentGroups.map((row) => [
                    row.group,
                    row.total,
                    formatPercentLabel(row.srRate),
                    formatPercentLabel(row.declineRate),
                  ])}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700">
                          <th className="px-2 py-1 text-left">{t('analysis.insights.paymentGroupAxis')}</th>
                          <th className="px-2 py-1 text-right">Total</th>
                          <th className="px-2 py-1 text-right">SR Rate</th>
                          <th className="px-2 py-1 text-right">Decline</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paymentGroups.map((row) => (
                          <tr key={row.group} className="border-b border-slate-100 dark:border-slate-800">
                            <td className="px-2 py-1 font-mono">{row.group}</td>
                            <td className="px-2 py-1 text-right">{row.total}</td>
                            <td className="px-2 py-1 text-right">{formatPercentLabel(row.srRate)}</td>
                            <td className="px-2 py-1 text-right">
                              {formatPercentLabel(row.declineRate)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </TableToolbar>
              )}
            </div>
          </details>
        </Section>
      )}

      {hasStatus && (
        <Section title={`🕐 ${t('analysis.insights.hourly')}`} defaultOpen={false}>
          <div className="mb-4 space-y-3">
            <RadioGroup
              label={t('analysis.insights.timeFilter')}
              options={TIME_FILTERS}
              value={timeHourly}
              onChange={setTimeHourly}
            />
            <RadioGroup
              label={t('analysis.insights.chartType')}
              options={CHART_TYPES}
              value={chartHourly}
              onChange={setChartHourly}
            />
          </div>
          {timeHourly === 'Hour' ? (
            <>
              <SingleSeriesChart
                data={hourlyData}
                xKey="label"
                yKey="count"
                chartType={chartHourly}
                title={t('analysis.insights.hourlyCount')}
                color="#64748b"
                seriesName={t('analysis.insights.countAxis')}
                xAxisLabel={t('analysis.insights.hourAxis')}
                yAxisLabel={t('analysis.insights.countAxis')}
                exportChapter="channels"
              />
              <div className="mt-6">
                <SingleSeriesChart
                  data={hourlyData}
                  xKey="label"
                  yKey="srRate"
                  chartType={chartHourly}
                  title={t('analysis.insights.hourlySr')}
                  color="#22c55e"
                  yMax={100}
                  valueFormatter={(v) => formatPercentLabel(v)}
                  seriesName={t('analysis.insights.srRate')}
                  xAxisLabel={t('analysis.insights.hourAxis')}
                  yAxisLabel={t('analysis.insights.srRate')}
                  exportChapter="channels"
                />
              </div>
            </>
          ) : (
            <>
              <SingleSeriesChart
                data={hourlyTrendData || []}
                yKey="srCount"
                chartType={chartHourly}
                title={t('analysis.insights.hourlyTrendCount')}
                color="#64748b"
                seriesName={t('analysis.insights.countAxis')}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.countAxis')}
                exportChapter="channels"
              />
              <div className="mt-6">
                <SingleSeriesChart
                  data={hourlyTrendData || []}
                  yKey="srRate"
                  chartType={chartHourly}
                  title={t('analysis.insights.hourlyTrendSr')}
                  color="#22c55e"
                  yMax={100}
                  valueFormatter={(v) => formatPercentLabel(v)}
                  seriesName={t('analysis.insights.srRate')}
                  xAxisLabel={t('analysis.insights.timeAxis')}
                  yAxisLabel={t('analysis.insights.srRate')}
                  exportChapter="channels"
                />
              </div>
            </>
          )}
        </Section>
      )}

      </Chapter>

      <Chapter
        title={t('analysis.insights.chapterFailures')}
        subtitle={t('analysis.insights.chapterFailuresSub')}
      >
      {hasRejected && (
        <Section title={`🚫 ${t('analysis.insights.rejectedSection')}`}>
          <div className="mb-4 space-y-3">
            <RadioGroup
              label={t('analysis.insights.timeFilter')}
              options={TIME_FILTERS}
              value={timeRejected}
              onChange={setTimeRejected}
            />
            <RadioGroup
              label={t('analysis.insights.chartType')}
              options={CHART_TYPES}
              value={chartRejected}
              onChange={setChartRejected}
            />
          </div>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label={t('analysis.insights.rejectedCount')} value={rejectedInsights.count} />
            <Metric
              label={t('analysis.insights.rejectedRate')}
              value={formatPercentLabel(rejectedInsights.rejectRate)}
            />
            <Metric
              label={t('analysis.insights.rejectedAmount')}
              value={formatVnd(rejectedInsights.totalAmount)}
            />
            <Metric
              label={t('analysis.insights.topRejectReason')}
              value={
                <span className="block truncate text-sm" title={rejectedInsights.topReason || ''}>
                  {rejectedInsights.topReason || '—'}
                </span>
              }
            />
          </div>

          <div className="space-y-6">
            <StatusTimeChart
              data={rejectedInsights.reasonOverTimeSeries}
              chartType={chartRejected}
              stacked
              title={t('analysis.insights.rejectedOverTime')}
              xAxisLabel={t('analysis.insights.timeAxis')}
              yAxisLabel={t('analysis.insights.countAxis')}
              exportChapter="failures"
            />
            {rejectedCodeOverTime.length > 0 && (
              <StatusTimeChart
                data={rejectedCodeOverTime}
                chartType={chartRejected}
                stacked
                title={t('analysis.insights.rejectedCodeOverTime')}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.countAxis')}
                exportChapter="failures"
              />
            )}
            {rejectedChannelPairOverTime.length > 0 && (
              <StatusTimeChart
                data={rejectedChannelPairOverTime}
                chartType={chartRejected}
                stacked
                title={t('analysis.insights.rejectedChannelReasonOverTime')}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.countAxis')}
                exportChapter="failures"
              />
            )}
          </div>

          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-brand-600">
              {t('analysis.insights.rejectedByReason')}
            </summary>
            <div className="mt-2 space-y-4">
              <TableToolbar
                title={t('analysis.insights.rejectedByCode')}
                headers={[t('analysis.insights.response'), t('analysis.insights.countAxis')]}
                rows={rejectedInsights.byCode.map((row) => [row.code, row.count])}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className="px-2 py-1 text-left">{t('analysis.insights.response')}</th>
                        <th className="px-2 py-1 text-right">{t('analysis.insights.countAxis')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rejectedInsights.byCode.map((row) => (
                        <tr key={row.code} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="px-2 py-1 font-mono">{row.code}</td>
                          <td className="px-2 py-1 text-right">{row.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </TableToolbar>
              {rejectedInsights.byChannelReason.length > 0 && (
                <TableToolbar
                  title={t('analysis.insights.rejectedChannelReason')}
                  headers={[
                    t('analysis.insights.channelReasonCol'),
                    t('analysis.insights.countAxis'),
                  ]}
                  rows={rejectedInsights.byChannelReason.map((p) => [
                    `${p.channel} · ${p.reason}`,
                    p.count,
                  ])}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700">
                          <th className="px-2 py-1 text-left">{t('analysis.insights.channelReasonCol')}</th>
                          <th className="px-2 py-1 text-right">{t('analysis.insights.countAxis')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rejectedInsights.byChannelReason.map((p) => (
                          <tr
                            key={`${p.channel}|${p.reason}`}
                            className="border-b border-slate-100 dark:border-slate-800"
                          >
                            <td className="px-2 py-1">{p.channel} · {p.reason}</td>
                            <td className="px-2 py-1 text-right">{p.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </TableToolbar>
              )}
            </div>
          </details>

          <div className="mt-6">
            <TableToolbar
              title={t('analysis.insights.rejectedReasonTable')}
              headers={[
                t('analysis.insights.reasonCol'),
                t('analysis.insights.response'),
                t('analysis.insights.countAxis'),
                t('analysis.insights.shareCol'),
                t('analysis.insights.amount'),
              ]}
              rows={rejectedInsights.byReasonAll.map((row) => [
                row.reason,
                row.code || '—',
                row.count,
                formatPercentLabel(row.share),
                formatVnd(row.amount),
              ])}
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th className="px-2 py-1 text-left">{t('analysis.insights.reasonCol')}</th>
                      <th className="px-2 py-1 text-left">{t('analysis.insights.response')}</th>
                      <th className="px-2 py-1 text-right">{t('analysis.insights.countAxis')}</th>
                      <th className="px-2 py-1 text-right">{t('analysis.insights.shareCol')}</th>
                      <th className="px-2 py-1 text-right">{t('analysis.insights.amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rejectedInsights.byReasonAll.map((row) => (
                      <tr key={row.reason} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="px-2 py-1">{row.reason}</td>
                        <td className="px-2 py-1 font-mono">{row.code || '—'}</td>
                        <td className="px-2 py-1 text-right">{row.count}</td>
                        <td className="px-2 py-1 text-right">{formatPercentLabel(row.share)}</td>
                        <td className="px-2 py-1 text-right">{formatVnd(row.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </TableToolbar>
          </div>

          {rejectedInsights.topByAmount.length > 0 && (
            <div className="mt-6">
              <TableToolbar
                title={t('analysis.insights.rejectedTopAmount')}
                headers={[
                  t('analysis.insights.invoice'),
                  t('analysis.insights.channelCol'),
                  t('analysis.insights.amount'),
                  t('analysis.insights.reasonCol'),
                  t('analysis.insights.timeAxis'),
                ]}
                rows={rejectedInsights.topByAmount.map((row) => [
                  row.invoiceNo || '—',
                  row.channel || '—',
                  row.transactionAmount,
                  row.responseDescription || row.responseCode || '—',
                  formatDateTime(row.parsedDateTime),
                ])}
              >
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className="px-2 py-1 text-left">{t('analysis.insights.invoice')}</th>
                        <th className="px-2 py-1 text-left">{t('analysis.insights.channelCol')}</th>
                        <th className="px-2 py-1 text-right">{t('analysis.insights.amount')}</th>
                        <th className="px-2 py-1 text-left">{t('analysis.insights.reasonCol')}</th>
                        <th className="px-2 py-1 text-left">{t('analysis.insights.timeAxis')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rejectedInsights.topByAmount.map((row, i) => (
                        <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="px-2 py-1 font-mono">{row.invoiceNo || '—'}</td>
                          <td className="px-2 py-1">{row.channel || '—'}</td>
                          <td className="px-2 py-1 text-right text-red-600 dark:text-red-400">
                            {row.transactionAmount.toLocaleString()}
                          </td>
                          <td className="px-2 py-1">
                            {row.responseDescription || row.responseCode || '—'}
                          </td>
                          <td className="px-2 py-1 font-mono">{formatDateTime(row.parsedDateTime)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </TableToolbar>
            </div>
          )}

          {rejectedInsights.byGroupReason.length > 0 && (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm text-brand-600">
                {t('analysis.insights.rejectedGroupReason')}
              </summary>
              <div className="mt-2">
                <TableToolbar
                  headers={[
                    t('analysis.insights.paymentGroupAxis'),
                    t('analysis.insights.reasonCol'),
                    t('analysis.insights.countAxis'),
                    t('analysis.insights.amount'),
                  ]}
                  rows={rejectedInsights.byGroupReason.map((row) => [
                    row.group,
                    row.reason,
                    row.count,
                    formatVnd(row.amount),
                  ])}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700">
                          <th className="px-2 py-1 text-left">{t('analysis.insights.paymentGroupAxis')}</th>
                          <th className="px-2 py-1 text-left">{t('analysis.insights.reasonCol')}</th>
                          <th className="px-2 py-1 text-right">{t('analysis.insights.countAxis')}</th>
                          <th className="px-2 py-1 text-right">{t('analysis.insights.amount')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rejectedInsights.byGroupReason.map((row) => (
                          <tr
                            key={`${row.group}|${row.reason}`}
                            className="border-b border-slate-100 dark:border-slate-800"
                          >
                            <td className="px-2 py-1 font-mono">{row.group}</td>
                            <td className="px-2 py-1">{row.reason}</td>
                            <td className="px-2 py-1 text-right">{row.count}</td>
                            <td className="px-2 py-1 text-right">{formatVnd(row.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </TableToolbar>
              </div>
            </details>
          )}
        </Section>
      )}

      {hasResponse && (
        <Section title={`🔢 ${t('analysis.insights.responseCodes')}`} defaultOpen={false}>
          <div className="mb-4 space-y-3">
            <RadioGroup
              label={t('analysis.insights.timeFilter')}
              options={TIME_FILTERS}
              value={timeResponse}
              onChange={setTimeResponse}
            />
            <RadioGroup
              label={t('analysis.insights.chartType')}
              options={CHART_TYPES}
              value={chartResponse}
              onChange={setChartResponse}
            />
          </div>
          <div className="space-y-6">
            {responseOverTime.length > 0 && (
              <StatusTimeChart
                data={responseOverTime}
                chartType={chartResponse}
                stacked
                title={t('analysis.insights.responseOverTime')}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.countAxis')}
                exportChapter="failures"
              />
            )}
            {responseCodeOverTime.length > 0 && (
              <StatusTimeChart
                data={responseCodeOverTime}
                chartType={chartResponse}
                stacked
                title={t('analysis.insights.responseCodeOverTime')}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.countAxis')}
                exportChapter="failures"
              />
            )}
          </div>
          <div className="mt-4">
            <TableToolbar
              headers={[t('analysis.insights.response'), 'Count']}
              rows={(responseDescs.length ? responseDescs : responseCodes).map((row) => [
                row.description || row.code,
                row.count,
              ])}
            >
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <th className="py-1 text-left">{t('analysis.insights.response')}</th>
                    <th className="py-1 text-right">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {(responseDescs.length ? responseDescs : responseCodes).map((row) => (
                    <tr
                      key={row.description || row.code}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-1 font-mono">{row.description || row.code}</td>
                      <td className="py-1 text-right">{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableToolbar>
          </div>
        </Section>
      )}

      </Chapter>

      <Chapter
        title={t('analysis.insights.chapterEconomics')}
        subtitle={t('analysis.insights.chapterEconomicsSub')}
      >
      {fees.count > 0 && (
        <Section title={`💸 ${t('analysis.insights.fees')}`} defaultOpen={false}>
          <div className="mb-4 space-y-3">
            <RadioGroup
              label={t('analysis.insights.timeFilter')}
              options={TIME_FILTERS}
              value={timeFees}
              onChange={setTimeFees}
            />
            <RadioGroup
              label={t('analysis.insights.chartType')}
              options={CHART_TYPES}
              value={chartFees}
              onChange={setChartFees}
            />
          </div>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="MDR / Fees" value={formatVnd(fees.mdr)} />
            <Metric label="Trans Fees" value={formatVnd(fees.transFees)} />
            <Metric label="VAT" value={formatVnd(fees.vat)} />
            <Metric label="Net" value={formatVnd(fees.net)} />
          </div>
          <StatusTimeChart
            data={feesOverTime}
            chartType={chartFees}
            stacked
            title={t('analysis.insights.feeOverTime')}
            valueFormatter={(v) => formatVnd(v)}
            xAxisLabel={t('analysis.insights.timeAxis')}
            yAxisLabel={t('analysis.insights.amount')}
            exportChapter="economics"
          />
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-brand-600">
              {t('analysis.insights.feeBreakdown')}
            </summary>
            <div className="mt-2">
              <TableToolbar
                headers={[t('analysis.insights.feeTypeAxis'), t('analysis.insights.amount')]}
                rows={feeChartData.map((row) => [row.label, formatVnd(row.totalAmount)])}
              >
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th className="py-1 text-left">{t('analysis.insights.feeTypeAxis')}</th>
                      <th className="py-1 text-right">{t('analysis.insights.amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feeChartData.map((row) => (
                      <tr key={row.label} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="py-1">{row.label}</td>
                        <td className="py-1 text-right">{formatVnd(row.totalAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableToolbar>
            </div>
          </details>
        </Section>
      )}

      {(hasCardType || hasCountry) && (
        <Section title={`🌍 ${t('analysis.insights.cardCountry')}`} defaultOpen={false}>
          <div className="mb-4 space-y-3">
            <RadioGroup
              label={t('analysis.insights.timeFilter')}
              options={TIME_FILTERS}
              value={timeCard}
              onChange={setTimeCard}
            />
            <RadioGroup
              label={t('analysis.insights.chartType')}
              options={CHART_TYPES}
              value={chartCard}
              onChange={setChartCard}
            />
          </div>
          <div className="space-y-6">
            {hasCardType && cardOverTime.length > 0 && (
              <StatusTimeChart
                data={cardOverTime}
                chartType={chartCard}
                stacked
                title={t('analysis.insights.cardOverTime')}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.countAxis')}
                exportChapter="economics"
              />
            )}
            {hasCountry && countryOverTime.length > 0 && (
              <StatusTimeChart
                data={countryOverTime}
                chartType={chartCard}
                stacked
                title={t('analysis.insights.countryOverTime')}
                xAxisLabel={t('analysis.insights.timeAxis')}
                yAxisLabel={t('analysis.insights.countAxis')}
                exportChapter="economics"
              />
            )}
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-brand-600">
              {t('analysis.insights.viewTable')}
            </summary>
            <div className="mt-2 grid gap-4 lg:grid-cols-2">
              {hasCardType && (
                <TableToolbar
                  title={t('analysis.insights.cardType')}
                  headers={[t('analysis.insights.cardType'), t('analysis.insights.countAxis')]}
                  rows={cardTypes.map((row) => [row.cardType, row.count])}
                >
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className="py-1 text-left">{t('analysis.insights.cardType')}</th>
                        <th className="py-1 text-right">{t('analysis.insights.countAxis')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cardTypes.map((row) => (
                        <tr key={row.cardType} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="py-1">{row.cardType}</td>
                          <td className="py-1 text-right">{row.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableToolbar>
              )}
              {hasCountry && (
                <TableToolbar
                  title={t('analysis.insights.country')}
                  headers={[t('analysis.insights.countryAxis'), t('analysis.insights.countAxis')]}
                  rows={countries.map((row) => [row.country, row.count])}
                >
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className="py-1 text-left">{t('analysis.insights.countryAxis')}</th>
                        <th className="py-1 text-right">{t('analysis.insights.countAxis')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {countries.map((row) => (
                        <tr key={row.country} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="py-1">{row.country}</td>
                          <td className="py-1 text-right">{row.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableToolbar>
              )}
            </div>
          </details>
        </Section>
      )}

      </Chapter>
    </div>
    </ReportExportContext.Provider>
  )
}

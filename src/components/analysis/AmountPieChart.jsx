import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { statusColor } from '../../config/analysisConfig.js'
import ChartFrame from './ChartFrame.jsx'
import { formatCompactNumber, formatPercentLabel, truncateTick } from './chartLabels.jsx'

const AXIS_TICK = { fontSize: 11, fill: '#94a3b8' }
const LABEL_STYLE = {
  fill: '#f8fafc',
  fontSize: 11,
  fontWeight: 700,
  paintOrder: 'stroke',
  stroke: '#0f172a',
  strokeWidth: 3,
}

function AmountBars({ rows, chartH }) {
  return (
    <div className="w-full text-slate-200" style={{ height: chartH }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 8, right: 140, left: 4, bottom: 44 }}
          barCategoryGap="16%"
        >
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} horizontal={false} />
          <XAxis
            type="number"
            tick={AXIS_TICK}
            tickFormatter={formatCompactNumber}
            label={{
              value: 'Amount (VND)',
              position: 'insideBottom',
              offset: -14,
              fontSize: 11,
              fill: '#94a3b8',
            }}
          />
          <YAxis
            type="category"
            dataKey="status"
            width={168}
            tick={{ fontSize: 11, fill: '#e2e8f0' }}
            tickFormatter={(v) => truncateTick(v, 22)}
            interval={0}
          />
          <Tooltip
            formatter={(v, _name, item) => {
              const pct = item?.payload?.pct
              return [`${Number(v).toLocaleString()} VND (${pct}%)`, 'Amount']
            }}
            labelFormatter={(label) => String(label)}
            contentStyle={{
              background: '#0f172a',
              border: '1px solid #334155',
              borderRadius: 8,
              color: '#e2e8f0',
            }}
          />
          <Bar
            dataKey="totalAmount"
            name="Amount"
            radius={[0, 5, 5, 0]}
            maxBarSize={34}
            isAnimationActive={false}
          >
            {rows.map((entry) => (
              <Cell key={entry.status} fill={entry.fill} />
            ))}
            <LabelList dataKey="amountLabel" position="right" offset={8} style={LABEL_STYLE} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function PercentBars({ rows, chartH }) {
  const maxPct = Math.max(10, ...rows.map((r) => r.pct || 0))
  return (
    <div className="w-full text-slate-200" style={{ height: chartH }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 8, right: 72, left: 4, bottom: 44 }}
          barCategoryGap="16%"
        >
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} horizontal={false} />
          <XAxis
            type="number"
            domain={[0, Math.min(100, Math.ceil(maxPct / 5) * 5 + 5)]}
            tick={AXIS_TICK}
            tickFormatter={formatPercentLabel}
            label={{
              value: 'Share (%)',
              position: 'insideBottom',
              offset: -14,
              fontSize: 11,
              fill: '#94a3b8',
            }}
          />
          <YAxis
            type="category"
            dataKey="status"
            width={168}
            tick={{ fontSize: 11, fill: '#e2e8f0' }}
            tickFormatter={(v) => truncateTick(v, 22)}
            interval={0}
          />
          <Tooltip
            formatter={(v, _name, item) => {
              const amount = item?.payload?.totalAmount
              return [
                `${formatPercentLabel(v)} (${Number(amount).toLocaleString()} VND)`,
                'Share',
              ]
            }}
            labelFormatter={(label) => String(label)}
            contentStyle={{
              background: '#0f172a',
              border: '1px solid #334155',
              borderRadius: 8,
              color: '#e2e8f0',
            }}
          />
          <Bar
            dataKey="pct"
            name="Share"
            radius={[0, 5, 5, 0]}
            maxBarSize={34}
            isAnimationActive={false}
          >
            {rows.map((entry) => (
              <Cell key={entry.status} fill={entry.fill} />
            ))}
            <LabelList dataKey="pctLabel" position="right" offset={8} style={LABEL_STYLE} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/**
 * Amount-by-status charts: absolute VND bars + share (%) bars.
 * Built-in LabelList position="right" so values always render next to columns.
 */
export default function AmountPieChart({ data, title, exportChapter = '' }) {
  if (!data?.length) return null

  const total = data.reduce((s, d) => s + (d.totalAmount || 0), 0)
  const rows = [...data]
    .map((d) => {
      const pct = total > 0 ? Math.round((d.totalAmount / total) * 1000) / 10 : 0
      return {
        ...d,
        fill: statusColor(d.status),
        pct,
        amountLabel: `${formatCompactNumber(d.totalAmount)} · ${formatPercentLabel(pct)}`,
        pctLabel: formatPercentLabel(pct),
      }
    })
    .sort((a, b) => b.totalAmount - a.totalAmount)

  const legendItems = rows.map((d) => ({ label: d.status, color: d.fill }))
  const rowH = Math.max(28, Math.min(42, Math.floor(380 / Math.max(rows.length, 1))))
  const chartH = Math.max(340, rows.length * rowH + 56)

  return (
    <div className="space-y-6">
      <ChartFrame title={title} legendItems={legendItems} exportChapter={exportChapter}>
        <div className="mb-2 text-center text-xs font-medium text-slate-300">
          Total: {Number(total).toLocaleString()} VND
        </div>
        <AmountBars rows={rows} chartH={chartH} />
      </ChartFrame>

      <ChartFrame
        title={`${title} (%)`}
        legendItems={legendItems}
        exportChapter={exportChapter}
      >
        <PercentBars rows={rows} chartH={chartH} />
      </ChartFrame>
    </div>
  )
}

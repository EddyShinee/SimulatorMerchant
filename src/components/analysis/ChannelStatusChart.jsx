import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { statusColor } from '../../config/analysisConfig.js'
import ChartFrame from './ChartFrame.jsx'
import { formatCompactNumber, truncateTick } from './chartLabels.jsx'

const LABEL_STYLE = {
  fill: '#f8fafc',
  fontSize: 11,
  fontWeight: 600,
  paintOrder: 'stroke',
  stroke: '#0f172a',
  strokeWidth: 2.5,
}

const TOP_N = 12

function buildRows(data) {
  const byChannel = new Map()
  const statusSet = new Set()

  for (const row of data || []) {
    const channel = row.bucket || row.channel
    const status = row.status
    const count = Number(row.count) || 0
    if (!channel || !status || !count) continue
    statusSet.add(status)
    if (!byChannel.has(channel)) byChannel.set(channel, { channel, __total: 0 })
    const rec = byChannel.get(channel)
    rec[status] = (rec[status] || 0) + count
    rec.__total += count
  }

  const sorted = [...byChannel.values()].sort((a, b) => b.__total - a.__total)
  const top = sorted.slice(0, TOP_N)
  const rest = sorted.slice(TOP_N)

  if (rest.length) {
    const other = { channel: 'Other', __total: 0 }
    for (const row of rest) {
      other.__total += row.__total
      for (const [key, val] of Object.entries(row)) {
        if (key === 'channel' || key === '__total') continue
        other[key] = (other[key] || 0) + val
      }
    }
    top.push(other)
  }

  // Largest channels at top of horizontal chart
  return {
    rows: top.sort((a, b) => a.__total - b.__total),
    statuses: [...statusSet].sort((a, b) => a.localeCompare(b)),
  }
}

function segmentLabel(status) {
  return (props) => {
    const value = Number(props.value)
    const width = Number(props.width ?? props.viewBox?.width)
    if (!value || !Number.isFinite(width) || width < 36) return null
    const x = Number(props.x ?? props.viewBox?.x)
    const y = Number(props.y ?? props.viewBox?.y)
    const height = Number(props.height ?? props.viewBox?.height) || 18
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    return (
      <text
        x={x + width / 2}
        y={y + height / 2 + 3.5}
        textAnchor="middle"
        style={LABEL_STYLE}
      >
        {formatCompactNumber(value)}
      </text>
    )
  }
}

function totalLabel(props) {
  const value = Number(props.value ?? props.payload?.__total)
  if (!value) return null
  const x = Number(props.x ?? props.viewBox?.x)
  const y = Number(props.y ?? props.viewBox?.y)
  const width = Number(props.width ?? props.viewBox?.width) || 0
  const height = Number(props.height ?? props.viewBox?.height) || 18
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return (
    <text
      x={x + width + 8}
      y={y + height / 2 + 3.5}
      textAnchor="start"
      style={LABEL_STYLE}
    >
      {formatCompactNumber(value)}
    </text>
  )
}

/**
 * Channel × status volume — stacked horizontal bars (top channels).
 * Replaces the unreadable grouped vertical StatusTimeChart.
 */
export default function ChannelStatusChart({ data, title, exportChapter = '' }) {
  const { rows, statuses } = buildRows(data)
  if (!rows.length) return <p className="text-sm text-slate-400">No channel data</p>

  const legendItems = statuses.map((status) => ({
    label: status,
    color: statusColor(status),
  }))

  const chartH = Math.max(360, rows.length * 36 + 64)

  return (
    <ChartFrame title={title} legendItems={legendItems} exportChapter={exportChapter}>
      <p className="mb-2 text-center text-xs text-slate-400">
        Top {Math.min(TOP_N, rows.filter((r) => r.channel !== 'Other').length)} channels by volume
        {rows.some((r) => r.channel === 'Other') ? ' · others grouped' : ''}
      </p>
      <div className="w-full text-slate-200" style={{ height: chartH }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 8, right: 56, left: 4, bottom: 44 }}
            barCategoryGap="18%"
          >
            <CartesianGrid strokeDasharray="3 3" opacity={0.22} horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              tickFormatter={formatCompactNumber}
              label={{
                value: 'Count',
                position: 'insideBottom',
                offset: -14,
                fontSize: 11,
                fill: '#94a3b8',
              }}
            />
            <YAxis
              type="category"
              dataKey="channel"
              width={88}
              tick={{ fontSize: 11, fill: '#e2e8f0' }}
              tickFormatter={(v) => truncateTick(v, 12)}
              interval={0}
            />
            <Tooltip
              formatter={(v, name) => [Number(v).toLocaleString(), name]}
              labelFormatter={(label, items) => {
                const total = items?.[0]?.payload?.__total
                return total != null ? `${label} · Total ${Number(total).toLocaleString()}` : String(label)
              }}
              contentStyle={{
                background: '#0f172a',
                border: '1px solid #334155',
                borderRadius: 8,
                color: '#e2e8f0',
              }}
            />
            {statuses.map((status, idx) => {
              const isLast = idx === statuses.length - 1
              return (
                <Bar
                  key={status}
                  dataKey={status}
                  name={status}
                  stackId="channel"
                  fill={statusColor(status)}
                  maxBarSize={28}
                  isAnimationActive={false}
                >
                  <LabelList dataKey={status} content={segmentLabel(status)} />
                  {isLast ? <LabelList dataKey="__total" content={totalLabel} /> : null}
                </Bar>
              )
            })}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  )
}

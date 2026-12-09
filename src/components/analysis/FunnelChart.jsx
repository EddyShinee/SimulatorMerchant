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

function funnelBarLabel(props) {
  const x = Number(props.x ?? props.viewBox?.x)
  const y = Number(props.y ?? props.viewBox?.y)
  const width = Number(props.width ?? props.viewBox?.width)
  const height = Number(props.height ?? props.viewBox?.height)
  const raw = props.value ?? props.payload?.labelText
  const text =
    raw != null && raw !== ''
      ? String(raw)
      : props.payload?.count != null
        ? `${Number(props.payload.count).toLocaleString()} · ${formatPercentLabel(props.payload.pct)}`
        : ''

  if (!text || !Number.isFinite(x) || !Number.isFinite(y)) return null
  if (Number(props.payload?.count) === 0) return null

  const w = Number.isFinite(width) ? width : 0
  const h = Number.isFinite(height) ? height : 18
  const inside = w >= 100
  const cx = inside ? x + w / 2 : x + w + 8
  const cy = y + h / 2 + 3.5

  return (
    <text
      x={cx}
      y={cy}
      fill={inside ? '#ffffff' : 'currentColor'}
      className={inside ? undefined : 'fill-slate-700 dark:fill-slate-200'}
      textAnchor={inside ? 'middle' : 'start'}
      fontSize={11}
      fontWeight={700}
      style={
        inside
          ? { paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.3)', strokeWidth: 2.5 }
          : undefined
      }
    >
      {text}
    </text>
  )
}

export default function FunnelChart({ data, title, exportChapter = '' }) {
  if (!data?.length) return <p className="text-sm text-slate-400">No funnel data</p>

  const total = data.find((d) => d.step === 'Total')?.count || data[0]?.count || 0
  const labeled = data.map((d) => {
    const pct = total > 0 ? Math.round((d.count / total) * 1000) / 10 : 0
    return {
      ...d,
      fill: statusColor(d.step),
      pct,
      labelText: `${Number(d.count).toLocaleString()} · ${formatPercentLabel(pct)}`,
    }
  })

  // Legend: status name only (values live on the bars)
  const legendItems = labeled
    .filter((d) => d.step !== 'Total')
    .map((d) => ({ label: d.step, color: d.fill }))

  const rowH = Math.max(28, Math.min(44, Math.floor(360 / Math.max(labeled.length, 1))))
  const chartH = Math.max(320, labeled.length * rowH + 48)

  return (
    <ChartFrame title={title} legendItems={legendItems} exportChapter={exportChapter}>
      <div className="w-full text-slate-600 dark:text-slate-300" style={{ height: chartH }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={labeled}
            layout="vertical"
            margin={{ top: 8, right: 120, left: 4, bottom: 44 }}
            barCategoryGap="18%"
          >
            <CartesianGrid strokeDasharray="3 3" opacity={0.25} horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: 11 }}
              allowDecimals={false}
              tickFormatter={formatCompactNumber}
              label={{ value: 'Count', position: 'insideBottom', offset: -14, fontSize: 11 }}
            />
            <YAxis
              type="category"
              dataKey="step"
              width={168}
              tick={{ fontSize: 11 }}
              tickFormatter={(v) => truncateTick(v, 22)}
              interval={0}
            />
            <Tooltip
              formatter={(v, _name, item) => {
                const pct = item?.payload?.pct
                return [`${Number(v).toLocaleString()} (${formatPercentLabel(pct)})`, 'Count']
              }}
              labelFormatter={(label) => String(label)}
            />
            <Bar
              dataKey="count"
              name="Count"
              radius={[0, 5, 5, 0]}
              maxBarSize={34}
              isAnimationActive={false}
            >
              {labeled.map((entry) => (
                <Cell key={entry.step} fill={entry.fill} />
              ))}
              <LabelList dataKey="labelText" content={funnelBarLabel} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  )
}

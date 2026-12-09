import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ChartFrame from './ChartFrame.jsx'
import {
  ChartYAxisShell,
  formatCompactNumber,
  formatPercentLabel,
  truncateTick,
} from './chartLabels.jsx'

/** High-contrast labels that stay visible in dark UI and Word/PNG export. */
const LABEL_STYLE = {
  fill: '#f8fafc',
  fontSize: 11,
  fontWeight: 700,
  paintOrder: 'stroke',
  stroke: '#0f172a',
  strokeWidth: 3,
}

function resolveFormatter(valueFormatter, yKey) {
  if (typeof valueFormatter === 'function') {
    return (v) => {
      const formatted = valueFormatter(v)
      if (typeof formatted === 'string' && formatted.includes('%')) return formatPercentLabel(v)
      if (typeof formatted === 'string' && /VND/i.test(formatted)) return formatCompactNumber(v)
      return formatCompactNumber(v)
    }
  }
  if (yKey && /rate|pct|percent/i.test(yKey)) return formatPercentLabel
  return formatCompactNumber
}

export default function SingleSeriesChart({
  data,
  xKey = 'bucket',
  yKey,
  chartType = 'Line',
  title,
  color = '#2E86AB',
  yMax,
  valueFormatter = (v) => v,
  xAxisLabel,
  yAxisLabel,
  seriesName,
  exportChapter = '',
}) {
  if (!data?.length) return <p className="text-sm text-slate-400">No chart data</p>

  const name = seriesName || yKey || 'Value'
  const labelFmt = resolveFormatter(valueFormatter, yKey)
  const isPercent = /rate|pct|percent/i.test(yKey || '') || /%/.test(String(yAxisLabel || ''))
  const showAllXTicks = data.length <= 24
  const hasYTitle = Boolean(yAxisLabel)

  const common = {
    data,
    margin: {
      top: 36,
      right: 24,
      left: 8,
      bottom: xAxisLabel ? 44 : 28,
    },
  }

  const axes = (
    <>
      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
      <XAxis
        dataKey={xKey}
        tick={{ fontSize: 10 }}
        interval={showAllXTicks ? 0 : 'preserveStartEnd'}
        angle={showAllXTicks && data.length > 8 ? -30 : 0}
        textAnchor={showAllXTicks && data.length > 8 ? 'end' : 'middle'}
        height={showAllXTicks && data.length > 8 ? 60 : 30}
        tickFormatter={(v) => truncateTick(v, 16)}
        label={
          xAxisLabel
            ? { value: xAxisLabel, position: 'insideBottom', offset: -14, fontSize: 11 }
            : undefined
        }
      />
      <YAxis
        tick={{ fontSize: 11 }}
        domain={yMax != null ? [0, yMax] : undefined}
        tickFormatter={labelFmt}
        width={isPercent ? 58 : 48}
      />
      <Tooltip
        formatter={(v) => [isPercent ? formatPercentLabel(v) : valueFormatter(v), name]}
        labelFormatter={(label) => String(label)}
      />
    </>
  )

  const valueLabels = (
    <LabelList
      dataKey={yKey}
      position="top"
      offset={8}
      style={LABEL_STYLE}
      formatter={(v) => labelFmt(v)}
    />
  )

  let chart
  if (chartType === 'Bar') {
    chart = (
      <BarChart {...common}>
        {axes}
        <Bar
          dataKey={yKey}
          name={name}
          fill={color}
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        >
          {valueLabels}
        </Bar>
      </BarChart>
    )
  } else if (chartType === 'Area') {
    chart = (
      <AreaChart {...common}>
        {axes}
        <Area
          type="monotone"
          dataKey={yKey}
          name={name}
          stroke={color}
          fill={color}
          fillOpacity={0.35}
          isAnimationActive={false}
        >
          {valueLabels}
        </Area>
      </AreaChart>
    )
  } else {
    chart = (
      <LineChart {...common}>
        {axes}
        <Line
          type="monotone"
          dataKey={yKey}
          name={name}
          stroke={color}
          strokeWidth={2}
          dot={{ r: 4, fill: color, strokeWidth: 0 }}
          activeDot={{ r: 5 }}
          isAnimationActive={false}
        >
          {valueLabels}
        </Line>
      </LineChart>
    )
  }

  return (
    <ChartFrame title={title} legendItems={[{ label: name, color }]} exportChapter={exportChapter}>
      <div className="h-[400px] w-full text-slate-200">
        <ChartYAxisShell label={hasYTitle ? yAxisLabel : ''}>
          <ResponsiveContainer width="100%" height="100%">
            {chart}
          </ResponsiveContainer>
        </ChartYAxisShell>
      </div>
    </ChartFrame>
  )
}

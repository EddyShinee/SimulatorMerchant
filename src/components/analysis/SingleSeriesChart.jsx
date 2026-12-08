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
  formatCompactNumber,
  formatPercentLabel,
  truncateTick,
  valueLabelContent,
} from './chartLabels.jsx'

function resolveFormatter(valueFormatter, yKey) {
  if (typeof valueFormatter === 'function') {
    return (v) => {
      const formatted = valueFormatter(v)
      // Prefer compact labels on-chart; keep full value for tooltip via valueFormatter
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
  const labelContent = valueLabelContent(labelFmt)
  const showAllXTicks = data.length <= 24

  const common = {
    data,
    margin: { top: 28, right: 20, left: 8, bottom: xAxisLabel ? 36 : 28 },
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
            ? { value: xAxisLabel, position: 'insideBottom', offset: -2, fontSize: 11 }
            : undefined
        }
      />
      <YAxis
        tick={{ fontSize: 11 }}
        domain={yMax != null ? [0, yMax] : undefined}
        tickFormatter={labelFmt}
        width={56}
        label={
          yAxisLabel
            ? {
                value: yAxisLabel,
                angle: -90,
                position: 'insideLeft',
                style: { textAnchor: 'middle', fontSize: 11 },
              }
            : undefined
        }
      />
      <Tooltip
        formatter={(v) => [valueFormatter(v), name]}
        labelFormatter={(label) => String(label)}
      />
    </>
  )

  let chart
  if (chartType === 'Bar') {
    chart = (
      <BarChart {...common}>
        {axes}
        <Bar dataKey={yKey} name={name} fill={color} radius={[4, 4, 0, 0]}>
          <LabelList dataKey={yKey} content={labelContent} />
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
        >
          <LabelList dataKey={yKey} content={labelContent} />
        </Area>
      </AreaChart>
    )
  } else {
    chart = (
      <LineChart {...common}>
        {axes}
        <Line type="monotone" dataKey={yKey} name={name} stroke={color} dot={{ r: 3 }}>
          <LabelList dataKey={yKey} content={labelContent} />
        </Line>
      </LineChart>
    )
  }

  return (
    <ChartFrame title={title} legendItems={[{ label: name, color }]} exportChapter={exportChapter}>
      <div className="h-[400px] w-full text-slate-600 dark:text-slate-300">
        <ResponsiveContainer width="100%" height="100%">
          {chart}
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  )
}

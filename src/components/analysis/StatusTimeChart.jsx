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
import { statusColor } from '../../config/analysisConfig.js'
import ChartFrame from './ChartFrame.jsx'
import {
  ChartYAxisShell,
  axisTick,
  axisTitle,
  formatCompactNumber,
  formatPercentLabel,
  stackedSegmentLabelContent,
  stackTotalLabelContent,
  tooltipBox,
  truncateTick,
  useChartInk,
  valueLabelContent,
} from './chartLabels.jsx'

function pivotSeries(data, valueKey) {
  const buckets = [...new Set(data.map((d) => d.bucket))].sort()
  const statuses = [...new Set(data.map((d) => d.status))].sort()
  return {
    chartData: buckets.map((bucket) => {
      const row = { bucket }
      for (const status of statuses) {
        row[status] = data.find((d) => d.bucket === bucket && d.status === status)?.[valueKey] ?? 0
      }
      return row
    }),
    statuses,
  }
}

function defaultLabelFormatter(valueKey, valueFormatter) {
  if (valueKey === 'rate' || valueKey === 'srRate') return formatPercentLabel
  if (typeof valueFormatter === 'function') {
    return (v) => {
      const formatted = valueFormatter(v)
      if (typeof formatted === 'string' && formatted.includes('%')) return formatPercentLabel(v)
      if (typeof formatted === 'string' && /VND/i.test(formatted)) return formatCompactNumber(v)
      return formatCompactNumber(v)
    }
  }
  return formatCompactNumber
}

export default function StatusTimeChart({
  data,
  valueKey = 'count',
  chartType = 'Bar',
  title,
  yLabel,
  stacked = false,
  yMax,
  valueFormatter = (v) => v,
  xAxisLabel,
  yAxisLabel,
  exportChapter = '',
}) {
  const ink = useChartInk()
  const { chartData: pivoted, statuses } = pivotSeries(data, valueKey)
  if (!pivoted.length) {
    return <p className="text-sm text-slate-400">No chart data</p>
  }

  const chartData = pivoted.map((row) => ({
    ...row,
    __total: statuses.reduce((sum, status) => sum + (Number(row[status]) || 0), 0),
  }))

  const labelFmt = defaultLabelFormatter(valueKey, valueFormatter)
  const dense = statuses.length > 4 || chartData.length > 16
  const labelContent = valueLabelContent(labelFmt, { fontSize: dense ? 9 : 10, ink })
  const isRate = valueKey === 'rate' || valueKey === 'srRate'
  // Stacked bars: labels inside segments; totals above stack
  const segmentLabelContent = stacked
    ? stackedSegmentLabelContent(labelFmt, {
        minValue: isRate ? 5 : 0,
        minHeight: isRate ? 14 : 16,
        fontSize: dense || isRate ? 9 : 10,
      })
    : labelContent
  const totalLabelContent = stackTotalLabelContent(labelFmt, { fontSize: dense ? 9 : 10, ink })
  const showAllXTicks = chartData.length <= 24
  const showPointLabels = true
  const showTotalLabels = chartType === 'Bar' && (stacked || statuses.length > 1)

  const yTitle = yAxisLabel || yLabel || ''
  const hasYTitle = Boolean(yTitle)
  const common = {
    data: chartData,
    margin: {
      top: 40,
      right: 20,
      left: 8,
      bottom: xAxisLabel ? 44 : 28,
    },
  }

  const axes = (
    <>
      <CartesianGrid stroke={ink.grid} strokeDasharray="3 3" />
      <XAxis
        dataKey="bucket"
        tick={axisTick(ink, 11)}
        interval={showAllXTicks ? 0 : 'preserveStartEnd'}
        angle={showAllXTicks && chartData.length > 8 ? -30 : 0}
        textAnchor={showAllXTicks && chartData.length > 8 ? 'end' : 'middle'}
        height={showAllXTicks && chartData.length > 8 ? 64 : 30}
        tickFormatter={(v) => truncateTick(v, 14)}
        label={axisTitle(ink, xAxisLabel)}
      />
      <YAxis
        tick={axisTick(ink, 11)}
        domain={yMax != null ? [0, yMax] : undefined}
        tickFormatter={labelFmt}
        width={isRate ? 58 : 48}
      />
      <Tooltip
        formatter={(v, name) => [valueFormatter(v), name]}
        labelFormatter={(label) => String(label)}
        contentStyle={tooltipBox(ink)}
      />
    </>
  )

  let chart
  if (chartType === 'Line') {
    chart = (
      <LineChart {...common}>
        {axes}
        {statuses.map((status) => (
          <Line
            key={status}
            type="monotone"
            dataKey={status}
            name={status}
            stroke={statusColor(status)}
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
          >
            {showPointLabels ? <LabelList dataKey={status} content={labelContent} /> : null}
          </Line>
        ))}
      </LineChart>
    )
  } else if (chartType === 'Area') {
    chart = (
      <AreaChart {...common}>
        {axes}
        {statuses.map((status) => (
          <Area
            key={status}
            type="monotone"
            dataKey={status}
            name={status}
            stackId={stacked ? 'a' : undefined}
            fill={statusColor(status)}
            stroke={statusColor(status)}
          >
            {showPointLabels ? <LabelList dataKey={status} content={labelContent} /> : null}
          </Area>
        ))}
      </AreaChart>
    )
  } else {
    chart = (
      <BarChart {...common}>
        {axes}
        {statuses.map((status, idx) => {
          const isLast = idx === statuses.length - 1
          return (
            <Bar
              key={status}
              dataKey={status}
              name={status}
              stackId={stacked ? 'a' : undefined}
              fill={statusColor(status)}
              radius={stacked ? [0, 0, 0, 0] : [3, 3, 0, 0]}
            >
              {showPointLabels ? (
                <LabelList dataKey={status} content={segmentLabelContent} />
              ) : null}
              {showTotalLabels && isLast ? (
                <LabelList dataKey="__total" content={totalLabelContent} />
              ) : null}
            </Bar>
          )
        })}
      </BarChart>
    )
  }

  const legendItems = statuses.map((status) => ({
    label: status,
    color: statusColor(status),
  }))

  return (
    <ChartFrame title={title} legendItems={legendItems} exportChapter={exportChapter}>
      <div className="h-[440px] w-full">
        <ChartYAxisShell label={hasYTitle ? yTitle : ''}>
          <ResponsiveContainer width="100%" height="100%">
            {chart}
          </ResponsiveContainer>
        </ChartYAxisShell>
      </div>
    </ChartFrame>
  )
}

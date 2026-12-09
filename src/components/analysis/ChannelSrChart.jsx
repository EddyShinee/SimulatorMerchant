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
import ChartFrame from './ChartFrame.jsx'
import {
  ChartYAxisShell,
  axisTick,
  axisTitle,
  formatPercentLabel,
  tooltipBox,
  truncateTick,
  useChartInk,
  valueLabelContent,
} from './chartLabels.jsx'

export default function ChannelSrChart({ data, title, exportChapter = '' }) {
  const ink = useChartInk()
  if (!data?.length) return <p className="text-sm text-slate-400">No channel data</p>

  const labelContent = valueLabelContent(formatPercentLabel, { ink })
  const angled = data.length > 6

  return (
    <ChartFrame
      title={title}
      exportChapter={exportChapter}
      legendItems={[
        { label: 'SR Rate', color: '#2E86AB' },
        { label: 'Decline Rate', color: '#ef4444' },
      ]}
    >
      <div className="h-[420px] w-full">
        <ChartYAxisShell label="Rate (%)">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 28, right: 16, left: 4, bottom: angled ? 60 : 44 }}
            >
              <CartesianGrid stroke={ink.grid} strokeDasharray="3 3" />
              <XAxis
                dataKey="channel"
                tick={axisTick(ink, 11)}
                angle={angled ? -30 : 0}
                textAnchor={angled ? 'end' : 'middle'}
                interval={0}
                height={angled ? 70 : 36}
                tickFormatter={(v) => truncateTick(v, 12)}
                label={axisTitle(ink, 'Channel')}
              />
              <YAxis
                tick={axisTick(ink)}
                domain={[0, 100]}
                tickFormatter={formatPercentLabel}
                width={58}
              />
              <Tooltip
                formatter={(v, name) => [formatPercentLabel(v), name]}
                labelFormatter={(label) => {
                  const row = data.find((d) => d.channel === label)
                  if (!row) return String(label)
                  return `${label} · Total ${row.total ?? '—'}`
                }}
                contentStyle={tooltipBox(ink)}
              />
              <Bar dataKey="srRate" name="SR Rate" fill="#2E86AB" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="srRate" content={labelContent} />
              </Bar>
              <Bar dataKey="declineRate" name="Decline Rate" fill="#ef4444" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="declineRate" content={labelContent} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartYAxisShell>
      </div>
    </ChartFrame>
  )
}

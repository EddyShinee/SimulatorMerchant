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
import { formatPercentLabel, truncateTick, valueLabelContent } from './chartLabels.jsx'

export default function ChannelSrChart({ data, title, exportChapter = '' }) {
  if (!data?.length) return <p className="text-sm text-slate-400">No channel data</p>

  const labelContent = valueLabelContent(formatPercentLabel)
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
      <div className="h-[420px] w-full text-slate-600 dark:text-slate-300">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 28, right: 16, left: 56, bottom: angled ? 56 : 36 }}
          >
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis
              dataKey="channel"
              tick={{ fontSize: 10 }}
              angle={angled ? -30 : 0}
              textAnchor={angled ? 'end' : 'middle'}
              interval={0}
              height={angled ? 70 : 36}
              tickFormatter={(v) => truncateTick(v, 12)}
              label={{ value: 'Channel', position: 'insideBottom', offset: -2, fontSize: 11 }}
            />
            <YAxis
              tick={{ fontSize: 11 }}
              domain={[0, 100]}
              tickFormatter={formatPercentLabel}
              width={64}
              label={{
                value: 'Rate (%)',
                angle: -90,
                position: 'outsideLeft',
                style: { textAnchor: 'middle', fontSize: 11 },
              }}
            />
            <Tooltip
              formatter={(v, name) => [`${Number(v).toFixed(1)}%`, name]}
              labelFormatter={(label) => {
                const row = data.find((d) => d.channel === label)
                if (!row) return String(label)
                return `${label} · Total ${row.total ?? '—'}`
              }}
            />
            <Bar dataKey="srRate" name="SR Rate" fill="#2E86AB" radius={[4, 4, 0, 0]}>
              <LabelList dataKey="srRate" content={labelContent} />
            </Bar>
            <Bar dataKey="declineRate" name="Decline Rate" fill="#ef4444" radius={[4, 4, 0, 0]}>
              <LabelList dataKey="declineRate" content={labelContent} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  )
}

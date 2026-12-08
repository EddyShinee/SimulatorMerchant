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
import { formatCompactNumber, horizontalBarLabel } from './chartLabels.jsx'

export default function FunnelChart({ data, title, exportChapter = '' }) {
  if (!data?.length) return <p className="text-sm text-slate-400">No funnel data</p>

  const total = data.find((d) => d.step === 'Total')?.count || data[0]?.count || 0
  const labeled = data.map((d) => ({
    ...d,
    fill: statusColor(d.step),
    pct: total > 0 ? Math.round((d.count / total) * 1000) / 10 : 0,
  }))

  const legendItems = labeled
    .filter((d) => d.step !== 'Total')
    .map((d) => ({ label: d.step, color: d.fill }))

  return (
    <ChartFrame title={title} legendItems={legendItems} exportChapter={exportChapter}>
      <div className="h-[380px] w-full text-slate-600 dark:text-slate-300">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={labeled}
            layout="vertical"
            margin={{ top: 8, right: 72, left: 8, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: 11 }}
              allowDecimals={false}
              tickFormatter={formatCompactNumber}
              label={{ value: 'Count', position: 'insideBottom', offset: -2, fontSize: 11 }}
            />
            <YAxis
              type="category"
              dataKey="step"
              width={190}
              tick={{ fontSize: 11 }}
              label={{
                value: 'Status',
                angle: -90,
                position: 'insideLeft',
                style: { textAnchor: 'middle', fontSize: 11 },
              }}
            />
            <Tooltip
              formatter={(v, _name, item) => {
                const pct = item?.payload?.pct
                return [`${Number(v).toLocaleString()} (${pct}%)`, 'Count']
              }}
              labelFormatter={(label) => String(label)}
            />
            <Bar dataKey="count" name="Count" radius={[0, 4, 4, 0]}>
              {labeled.map((entry) => (
                <Cell key={entry.step} fill={entry.fill} />
              ))}
              <LabelList
                dataKey="count"
                content={(props) => {
                  const row = labeled[props.index] || props.payload
                  const pct = row?.pct
                  const countText = Number(props.value).toLocaleString()
                  return horizontalBarLabel({
                    ...props,
                    formatter: () => (pct != null ? `${countText} (${pct}%)` : countText),
                  })
                }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  )
}

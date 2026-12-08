import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { statusColor } from '../../config/analysisConfig.js'
import ChartFrame from './ChartFrame.jsx'
import { formatCompactNumber } from './chartLabels.jsx'

function pieLabel({ status, percent, totalAmount, cx, cy, midAngle, outerRadius }) {
  if (!percent || percent < 0.03) return null
  const RADIAN = Math.PI / 180
  const radius = outerRadius + 18
  const x = cx + radius * Math.cos(-midAngle * RADIAN)
  const y = cy + radius * Math.sin(-midAngle * RADIAN)
  const pct = `${(percent * 100).toFixed(1)}%`
  return (
    <text
      x={x}
      y={y}
      fill="currentColor"
      className="fill-slate-700 dark:fill-slate-200"
      textAnchor={x > cx ? 'start' : 'end'}
      dominantBaseline="central"
      fontSize={11}
      fontWeight={600}
    >
      {`${status}: ${formatCompactNumber(totalAmount)} (${pct})`}
    </text>
  )
}

export default function AmountPieChart({ data, title, exportChapter = '' }) {
  if (!data?.length) return null

  const total = data.reduce((s, d) => s + (d.totalAmount || 0), 0)
  const legendItems = data.map((entry) => {
    const pct = total > 0 ? ((entry.totalAmount / total) * 100).toFixed(1) : '0'
    return {
      label: `${entry.status}: ${Number(entry.totalAmount).toLocaleString()} VND (${pct}%)`,
      color: statusColor(entry.status),
    }
  })

  return (
    <ChartFrame title={title} legendItems={legendItems} exportChapter={exportChapter}>
      <div className="h-[460px] w-full text-slate-600 dark:text-slate-300">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 16, right: 24, bottom: 16, left: 24 }}>
            <Pie
              data={data}
              dataKey="totalAmount"
              nameKey="status"
              cx="50%"
              cy="50%"
              innerRadius={70}
              outerRadius={120}
              paddingAngle={2}
              label={pieLabel}
              labelLine
            >
              {data.map((entry) => (
                <Cell key={entry.status} fill={statusColor(entry.status)} />
              ))}
            </Pie>
            <Tooltip
              formatter={(v, name) => {
                const pct = total > 0 ? ((Number(v) / total) * 100).toFixed(1) : '0'
                return [`${Number(v).toLocaleString()} VND (${pct}%)`, name]
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  )
}

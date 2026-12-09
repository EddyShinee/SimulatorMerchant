import { useTheme } from '../../context/ThemeContext.jsx'

/** Shared label helpers for Analysis charts. */

/** Ink that stays readable on the chart background in light and dark mode. */
export function chartInk(isDark) {
  return {
    label: isDark ? '#f8fafc' : '#0f172a',
    halo: isDark ? '#020617' : '#ffffff',
    tick: isDark ? '#e2e8f0' : '#1e293b',
    axis: isDark ? '#cbd5e1' : '#334155',
    grid: isDark ? '#475569' : '#cbd5e1',
    tooltipBg: isDark ? '#0f172a' : '#ffffff',
    tooltipBorder: isDark ? '#334155' : '#e2e8f0',
    tooltipFg: isDark ? '#f8fafc' : '#0f172a',
  }
}

export function useChartInk() {
  const { theme } = useTheme()
  return chartInk(theme === 'dark')
}

export function axisTick(ink, fontSize = 11) {
  return { fontSize, fill: ink.tick, fontWeight: 600 }
}

export function axisTitle(ink, value, extra = {}) {
  if (!value) return undefined
  return {
    value,
    position: 'insideBottom',
    offset: -14,
    fontSize: 12,
    fontWeight: 600,
    fill: ink.axis,
    ...extra,
  }
}

export function tooltipBox(ink) {
  return {
    background: ink.tooltipBg,
    border: `1px solid ${ink.tooltipBorder}`,
    borderRadius: 8,
    color: ink.tooltipFg,
  }
}

/** Value sitting on the plot background (above a bar, beside a bar, on a line). */
export function outsideLabelStyle(ink, fontSize = 11) {
  return {
    fill: ink.label,
    fontSize,
    fontWeight: 700,
    paintOrder: 'stroke',
    stroke: ink.halo,
    strokeWidth: 3,
  }
}

/**
 * Y-axis title in its own left column — never overlaps Recharts tick labels.
 * Wrap chart + title with ChartYAxisShell.
 */
export function ChartYAxisTitle({ label }) {
  const ink = useChartInk()
  if (!label) return null
  return (
    <div
      className="pointer-events-none flex w-7 shrink-0 items-center justify-center self-stretch"
      aria-hidden
    >
      <span
        className="-rotate-90 whitespace-nowrap text-[11px] font-semibold tracking-wide"
        style={{ color: ink.axis }}
      >
        {label}
      </span>
    </div>
  )
}

/** Flex shell: optional Y title column + chart area. */
export function ChartYAxisShell({ label, className = '', children }) {
  return (
    <div className={`flex h-full w-full ${className}`.trim()}>
      <ChartYAxisTitle label={label} />
      <div className="min-h-0 min-w-0 flex-1">{children}</div>
    </div>
  )
}

export function formatCompactNumber(value) {
  if (value == null || !Number.isFinite(Number(value))) return ''
  const n = Number(value)
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1)}K`
  if (abs >= 1_000) return n.toLocaleString()
  if (Number.isInteger(n)) return String(n)
  return n.toFixed(1)
}

/**
 * Always one decimal: 51 → "51.0%", 51.89 → "51.9%".
 * Ignore extra args — Recharts tickFormatter calls (value, index).
 */
export function formatPercentLabel(value) {
  if (value == null || !Number.isFinite(Number(value))) return ''
  return `${Number(value).toFixed(1)}%`
}

/** Bar/line LabelList content — skip zeros to reduce clutter. */
export function valueLabelContent(formatter = formatCompactNumber, options = {}) {
  const fontSize = options.fontSize ?? 10
  const ink = options.ink || chartInk(false)
  const style = outsideLabelStyle(ink, fontSize)
  return ({ x, y, width, height, value, offset = 0 }) => {
    if (value == null || Number(value) === 0) return null
    if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) return null
    const text = formatter(value)
    if (!text) return null

    // Vertical bars only — Line/Area often pass width/height as 0
    const isBar =
      Number.isFinite(Number(width)) &&
      Number.isFinite(Number(height)) &&
      Number(width) > 0 &&
      Number(height) > 0
    if (isBar) {
      const cx = Number(x) + Number(width) / 2
      const cy = Number(y) - 4 - offset
      return (
        <text x={cx} y={cy} textAnchor="middle" style={style}>
          {text}
        </text>
      )
    }

    // Line / area dots
    return (
      <text x={Number(x)} y={Number(y) - 8 - offset} textAnchor="middle" style={style}>
        {text}
      </text>
    )
  }
}

/** Horizontal bar label — inside bar when wide enough, otherwise to the right. */
export function horizontalBarLabel({
  x,
  y,
  width,
  height,
  value,
  formatter = formatCompactNumber,
  minInsideWidth = 72,
  ink = chartInk(false),
}) {
  if (value == null || Number(value) === 0) return null
  const text = formatter(value)
  if (!text) return null
  const w = Number(width) || 0
  const h = Number(height) || 0
  const cy = Number(y) + h / 2 + 3.5
  const inside = w >= minInsideWidth
  const style = inside
    ? { fill: '#ffffff', fontSize: 11, fontWeight: 700, paintOrder: 'stroke', stroke: 'rgba(15,23,42,0.45)', strokeWidth: 3 }
    : outsideLabelStyle(ink, 11)
  return (
    <text
      x={inside ? Number(x) + w / 2 : Number(x) + w + 8}
      y={cy}
      textAnchor={inside ? 'middle' : 'start'}
      style={style}
    >
      {text}
    </text>
  )
}

/**
 * Labels centered inside stacked bar segments.
 * Skips thin / tiny segments so labels stay readable.
 */
export function stackedSegmentLabelContent(formatter = formatCompactNumber, options = {}) {
  const minValue = options.minValue ?? 0
  const minHeight = options.minHeight ?? 16
  const fontSize = options.fontSize ?? 10
  return ({ x, y, width, height, value }) => {
    if (value == null || Number(value) === 0) return null
    if (minValue && Number(value) < minValue) return null
    const h = Number(height)
    const w = Number(width)
    if (!Number.isFinite(h) || !Number.isFinite(w) || h < minHeight || w < 12) return null
    const text = formatter(value)
    if (!text) return null
    return (
      <text
        x={Number(x) + w / 2}
        y={Number(y) + h / 2 + 3.5}
        fill="#ffffff"
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight={700}
        style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.28)', strokeWidth: 2.5 }}
      >
        {text}
      </text>
    )
  }
}

/** Total label sitting above a stacked / grouped bar. */
export function stackTotalLabelContent(formatter = formatCompactNumber, options = {}) {
  const fontSize = options.fontSize ?? 10
  const ink = options.ink || chartInk(false)
  const style = outsideLabelStyle(ink, fontSize)
  return ({ x, y, width, value }) => {
    if (value == null || Number(value) === 0) return null
    if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) return null
    const text = formatter(value)
    if (!text) return null
    const w = Number(width) || 0
    return (
      <text x={Number(x) + w / 2} y={Number(y) - 6} textAnchor="middle" style={style}>
        {text}
      </text>
    )
  }
}

export function truncateTick(value, max = 14) {
  const s = String(value ?? '')
  if (s.length <= max) return s
  return `${s.slice(0, max - 1)}…`
}

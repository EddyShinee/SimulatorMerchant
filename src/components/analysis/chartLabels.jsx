/** Shared label helpers for Analysis charts. */

/**
 * Y-axis title in its own left column — never overlaps Recharts tick labels.
 * Wrap chart + title with ChartYAxisShell.
 */
export function ChartYAxisTitle({ label }) {
  if (!label) return null
  return (
    <div
      className="pointer-events-none flex w-7 shrink-0 items-center justify-center self-stretch"
      aria-hidden
    >
      <span className="-rotate-90 whitespace-nowrap text-[11px] font-medium tracking-wide text-slate-400">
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
        <text
          x={cx}
          y={cy}
          fill="currentColor"
          className="fill-slate-600 dark:fill-slate-300"
          textAnchor="middle"
          fontSize={fontSize}
          fontWeight={600}
        >
          {text}
        </text>
      )
    }

    // Line / area dots
    return (
      <text
        x={Number(x)}
        y={Number(y) - 8 - offset}
        fill="currentColor"
        className="fill-slate-600 dark:fill-slate-300"
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight={600}
      >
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
}) {
  if (value == null || Number(value) === 0) return null
  const text = formatter(value)
  if (!text) return null
  const w = Number(width) || 0
  const h = Number(height) || 0
  const cy = Number(y) + h / 2 + 3.5
  const inside = w >= minInsideWidth
  return (
    <text
      x={inside ? Number(x) + w / 2 : Number(x) + w + 8}
      y={cy}
      fill={inside ? '#ffffff' : 'currentColor'}
      className={inside ? undefined : 'fill-slate-700 dark:fill-slate-200'}
      textAnchor={inside ? 'middle' : 'start'}
      fontSize={11}
      fontWeight={700}
      style={inside ? { paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.25)', strokeWidth: 2 } : undefined}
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
  return ({ x, y, width, value }) => {
    if (value == null || Number(value) === 0) return null
    if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) return null
    const text = formatter(value)
    if (!text) return null
    const w = Number(width) || 0
    return (
      <text
        x={Number(x) + w / 2}
        y={Number(y) - 6}
        fill="currentColor"
        className="fill-slate-700 dark:fill-slate-200"
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight={700}
      >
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

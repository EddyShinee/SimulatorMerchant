/** Shared label helpers for Analysis charts. */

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

export function formatPercentLabel(value, digits = 1) {
  if (value == null || !Number.isFinite(Number(value))) return ''
  return `${Number(value).toFixed(digits)}%`
}

/** Bar/line LabelList content — skip zeros to reduce clutter. */
export function valueLabelContent(formatter = formatCompactNumber, options = {}) {
  const fontSize = options.fontSize ?? 10
  return ({ x, y, width, height, value, offset = 0 }) => {
    if (value == null || Number(value) === 0) return null
    if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) return null
    const text = formatter(value)
    if (!text) return null

    // Vertical bars: label above the bar (Recharts passes width/height)
    const isBar = width != null && height != null && Number.isFinite(Number(width))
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

/** Horizontal bar label to the right of the bar. */
export function horizontalBarLabel({ x, y, width, height, value, formatter = formatCompactNumber }) {
  if (value == null || Number(value) === 0) return null
  const text = formatter(value)
  if (!text) return null
  const cx = Number(x) + Number(width) + 6
  const cy = Number(y) + Number(height) / 2 + 3
  return (
    <text
      x={cx}
      y={cy}
      fill="currentColor"
      className="fill-slate-600 dark:fill-slate-300"
      textAnchor="start"
      fontSize={10}
      fontWeight={600}
    >
      {text}
    </text>
  )
}

export function truncateTick(value, max = 14) {
  const s = String(value ?? '')
  if (s.length <= max) return s
  return `${s.slice(0, max - 1)}…`
}

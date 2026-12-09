function slugify(text) {
  return String(text || 'chart')
    .normalize('NFKD')
    .replace(/[^\w\s-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60)
    .toLowerCase() || 'chart'
}

function isDarkMode() {
  return document.documentElement.classList.contains('dark')
}

function cloneSvgWithStyles(svg) {
  const clone = svg.cloneNode(true)
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')

  const bbox = svg.getBoundingClientRect()
  const width = Math.max(1, Math.ceil(bbox.width || Number(svg.getAttribute('width')) || 800))
  const height = Math.max(1, Math.ceil(bbox.height || Number(svg.getAttribute('height')) || 400))
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))
  clone.setAttribute('viewBox', svg.getAttribute('viewBox') || `0 0 ${width} ${height}`)

  // Inline computed text/fill colors so export matches theme
  const sourceNodes = svg.querySelectorAll('*')
  const cloneNodes = clone.querySelectorAll('*')
  sourceNodes.forEach((src, i) => {
    const dst = cloneNodes[i]
    if (!dst) return
    const style = window.getComputedStyle(src)
    const fill = style.fill
    const stroke = style.stroke
    const color = style.color
    const fontSize = style.fontSize
    const fontWeight = style.fontWeight
    const fontFamily = style.fontFamily
    const paintOrder = style.paintOrder
    const strokeWidth = style.strokeWidth
    if (fill && fill !== 'none') dst.setAttribute('fill', fill)
    if (stroke && stroke !== 'none') dst.setAttribute('stroke', stroke)
    if (strokeWidth && strokeWidth !== '0px') dst.setAttribute('stroke-width', strokeWidth)
    if (paintOrder && paintOrder !== 'normal') dst.setAttribute('paint-order', paintOrder)
    if (src.tagName === 'text' || src.tagName === 'tspan') {
      // Keep the painted fill. Inherited `color` is often a light gray from a
      // parent class and would hide labels on the white Word page.
      const textFill = fill && fill !== 'none' ? fill : color
      if (textFill) dst.setAttribute('fill', textFill)
      if (fontSize) dst.setAttribute('font-size', fontSize)
      if (fontWeight) dst.setAttribute('font-weight', fontWeight)
      if (fontFamily) dst.setAttribute('font-family', fontFamily)
    }
  })

  return { clone, width, height }
}

function svgToDataUrl(svgEl) {
  const xml = new XMLSerializer().serializeToString(svgEl)
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not render chart image.'))
    img.src = src
  })
}

/**
 * Render a chart root (legend + recharts SVG) to a PNG blob.
 * @param {HTMLElement} rootEl
 * @param {{ title?: string, pixelRatio?: number }} options
 */
export async function chartNodeToPngBlob(rootEl, { title = '', pixelRatio = 2 } = {}) {
  if (!rootEl) throw new Error('Chart element not found.')
  const svg = rootEl.querySelector('.recharts-surface') || rootEl.querySelector('svg')
  if (!svg) throw new Error('Chart SVG not found.')

  const { clone, width, height } = cloneSvgWithStyles(svg)
  const dark = isDarkMode()
  const bg = dark ? '#0f172a' : '#ffffff'
  const fg = dark ? '#e2e8f0' : '#334155'

  const legendEl = rootEl.querySelector('[data-chart-legend]')
  const legendItems = legendEl
    ? [...legendEl.querySelectorAll('[data-legend-item]')].map((item) => ({
        label: item.getAttribute('data-legend-label') || item.textContent?.trim() || '',
        color: item.getAttribute('data-legend-color') || '#94a3b8',
      }))
    : []

  const titleHeight = title ? 36 : 0
  const legendHeight = legendItems.length ? 28 : 0
  const pad = 16
  const canvasW = Math.ceil((width + pad * 2) * pixelRatio)
  const canvasH = Math.ceil((height + titleHeight + legendHeight + pad * 2) * pixelRatio)

  const canvas = document.createElement('canvas')
  canvas.width = canvasW
  canvas.height = canvasH
  const ctx = canvas.getContext('2d')
  ctx.scale(pixelRatio, pixelRatio)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, canvasW / pixelRatio, canvasH / pixelRatio)

  let y = pad
  if (title) {
    ctx.fillStyle = fg
    ctx.font = '600 14px ui-sans-serif, system-ui, sans-serif'
    ctx.textBaseline = 'top'
    ctx.fillText(title, pad, y)
    y += titleHeight
  }

  if (legendItems.length) {
    ctx.font = '500 12px ui-sans-serif, system-ui, sans-serif'
    ctx.textBaseline = 'middle'
    let x = pad
    const midY = y + legendHeight / 2
    for (const item of legendItems) {
      ctx.fillStyle = item.color
      ctx.fillRect(x, midY - 5, 10, 10)
      x += 14
      ctx.fillStyle = fg
      ctx.fillText(item.label, x, midY)
      x += ctx.measureText(item.label).width + 16
    }
    y += legendHeight
  }

  const img = await loadImage(svgToDataUrl(clone))
  ctx.drawImage(img, pad, y, width, height)

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed.'))), 'image/png')
  })
  return blob
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export async function copyBlobToClipboard(blob) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    throw new Error('Clipboard image copy is not supported in this browser.')
  }
  await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })])
}

export function chartFilename(title) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return `${slugify(title)}-${stamp}.png`
}

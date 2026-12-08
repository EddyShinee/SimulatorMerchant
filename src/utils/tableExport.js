function escapeTsvCell(value) {
  const s = value == null ? '' : String(value)
  if (/[\t\n\r"]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function slugify(text) {
  return (
    String(text || 'export')
      .normalize('NFKD')
      .replace(/[^\w\s-]+/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 60)
      .toLowerCase() || 'export'
  )
}

/** Build tab-separated text suitable for Excel / Google Sheets paste. */
export function tableToTsv(headers, rows) {
  const lines = [headers.map(escapeTsvCell).join('\t')]
  for (const row of rows) {
    lines.push(row.map(escapeTsvCell).join('\t'))
  }
  return lines.join('\n')
}

export async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.left = '-9999px'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(ta)
  if (!ok) throw new Error('Clipboard text copy is not supported in this browser.')
}

export function downloadTextFile(text, filename, mime = 'text/tab-separated-values;charset=utf-8') {
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function tsvFilename(title) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return `${slugify(title)}-${stamp}.tsv`
}

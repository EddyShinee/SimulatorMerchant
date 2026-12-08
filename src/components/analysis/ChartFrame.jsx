import { useRef, useState } from 'react'
import { useLanguage } from '../../context/LanguageContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import {
  chartFilename,
  chartNodeToPngBlob,
  copyBlobToClipboard,
  downloadBlob,
} from '../../utils/chartExport.js'

export function ChartLegend({ items = [] }) {
  if (!items.length) return null
  return (
    <div
      data-chart-legend
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
    >
      {items.map((item) => (
        <span
          key={item.label}
          data-legend-item
          data-legend-label={item.label}
          data-legend-color={item.color}
          className="inline-flex items-center gap-1.5"
        >
          <span
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ backgroundColor: item.color }}
            aria-hidden
          />
          {item.label}
        </span>
      ))}
    </div>
  )
}

export default function ChartFrame({
  title,
  legendItems = [],
  children,
  className = '',
  exportChapter = '',
}) {
  const { t } = useLanguage()
  const toast = useToast()
  const rootRef = useRef(null)
  const [busy, setBusy] = useState(false)

  const exportPng = async () => {
    if (!rootRef.current) throw new Error('Chart not ready.')
    return chartNodeToPngBlob(rootRef.current, { title: title || '' })
  }

  const handleDownload = async () => {
    setBusy(true)
    try {
      const blob = await exportPng()
      downloadBlob(blob, chartFilename(title))
      toast.success(t('analysis.insights.chartDownloaded'))
    } catch (err) {
      toast.error(err?.message || t('analysis.insights.chartExportFailed'))
    } finally {
      setBusy(false)
    }
  }

  const handleCopy = async () => {
    setBusy(true)
    try {
      const blob = await exportPng()
      await copyBlobToClipboard(blob)
      toast.success(t('analysis.insights.chartCopied'))
    } catch (err) {
      toast.error(err?.message || t('analysis.insights.chartExportFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      ref={rootRef}
      data-chart-export
      data-chart-title={title || ''}
      data-chart-chapter={exportChapter || ''}
      className={`space-y-2 ${className}`.trim()}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        {title ? (
          <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200">{title}</h4>
        ) : (
          <span />
        )}
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary px-2.5 py-1 text-xs"
            disabled={busy}
            onClick={handleCopy}
            title={t('analysis.insights.copyChart')}
          >
            {busy ? '…' : `📋 ${t('analysis.insights.copyChart')}`}
          </button>
          <button
            type="button"
            className="btn-secondary px-2.5 py-1 text-xs"
            disabled={busy}
            onClick={handleDownload}
            title={t('analysis.insights.downloadChart')}
          >
            {busy ? '…' : `⬇ ${t('analysis.insights.downloadChart')}`}
          </button>
        </div>
      </div>
      <ChartLegend items={legendItems} />
      {children}
    </div>
  )
}

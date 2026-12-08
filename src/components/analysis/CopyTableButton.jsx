import { useState } from 'react'
import { useLanguage } from '../../context/LanguageContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import {
  copyTextToClipboard,
  downloadTextFile,
  tableToTsv,
  tsvFilename,
} from '../../utils/tableExport.js'

export default function CopyTableButton({
  headers = [],
  rows = [],
  className = '',
  filenameTitle = 'table',
  showDownload = false,
}) {
  const { t } = useLanguage()
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const tsv = () => tableToTsv(headers, rows)
  const disabled = busy || !headers.length

  const handleCopy = async () => {
    if (!headers.length) return
    setBusy(true)
    try {
      await copyTextToClipboard(tsv())
      toast.success(t('analysis.insights.tableCopied'))
    } catch (err) {
      toast.error(err?.message || t('analysis.insights.tableCopyFailed'))
    } finally {
      setBusy(false)
    }
  }

  const handleDownload = () => {
    if (!headers.length) return
    setBusy(true)
    try {
      downloadTextFile(tsv(), tsvFilename(filenameTitle))
      toast.success(t('analysis.insights.tableDownloaded'))
    } catch (err) {
      toast.error(err?.message || t('analysis.insights.tableCopyFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`flex shrink-0 flex-wrap gap-2 ${className}`.trim()}>
      <button
        type="button"
        className="btn-secondary px-2.5 py-1 text-xs"
        disabled={disabled}
        onClick={handleCopy}
        title={t('analysis.insights.copyTable')}
      >
        {busy ? '…' : `📋 ${t('analysis.insights.copyTable')}`}
      </button>
      {showDownload ? (
        <button
          type="button"
          className="btn-secondary px-2.5 py-1 text-xs"
          disabled={disabled}
          onClick={handleDownload}
          title={t('analysis.insights.downloadTable')}
        >
          {busy ? '…' : `⬇ ${t('analysis.insights.downloadTable')}`}
        </button>
      ) : null}
    </div>
  )
}

/** Title row + copy (+ optional download) above a table. */
export function TableToolbar({
  title,
  headers,
  rows,
  children,
  filenameTitle,
  showDownload = false,
}) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {title ? (
          <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200">{title}</h4>
        ) : (
          <span />
        )}
        <CopyTableButton
          headers={headers}
          rows={rows}
          filenameTitle={filenameTitle || title || 'table'}
          showDownload={showDownload}
        />
      </div>
      {children}
    </div>
  )
}

/** Export bar for KPI / metric cards (Metric → Value as TSV). */
export function MetricsExportBar({ items = [], title = 'metrics', className = '' }) {
  const headers = ['Metric', 'Value']
  const rows = items.map((item) => [item.label, item.value])
  if (!items.length) return null
  return (
    <div className={`mb-3 flex flex-wrap items-center justify-end gap-2 ${className}`.trim()}>
      <CopyTableButton
        headers={headers}
        rows={rows}
        filenameTitle={title}
        showDownload
      />
    </div>
  )
}

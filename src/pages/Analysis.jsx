import { useCallback, useRef, useState } from 'react'
import { useLanguage } from '../context/LanguageContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import LoadingOverlay from '../components/LoadingOverlay.jsx'
import AnalysisDashboard from '../components/AnalysisDashboard.jsx'
import { REPORT_ACCEPT } from '../config/analysisConfig.js'
import { parseMerchantReportFile } from '../utils/parseMerchantReport.js'

function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export default function Analysis() {
  const { t } = useLanguage()
  const toast = useToast()
  const inputRef = useRef(null)

  const [loading, setLoading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState('')
  const [fileMeta, setFileMeta] = useState(null)
  const [rows, setRows] = useState(null)
  const [reportMeta, setReportMeta] = useState(null)

  const resolveError = useCallback(
    (code, meta) => {
      const key = `analysis.errors.${code}`
      const msg = t(key)
      if (msg !== key) return msg
      if (meta?.message) return meta.message
      return code || t('analysis.parseFailed')
    },
    [t]
  )

  const handleFile = useCallback(
    async (file) => {
      if (!file) return
      setError('')
      setRows(null)
      setReportMeta(null)
      setFileMeta({ name: file.name, size: file.size })
      setLoading(true)

      try {
        const result = await parseMerchantReportFile(file)
        if (result.error) {
          const msg = resolveError(result.error, result.meta)
          setError(msg)
          toast.warning(msg)
          return
        }
        setRows(result.rows)
        setReportMeta({
          ...result.meta,
          fileName: file.name,
          fileSize: file.size,
          headers: result.headers,
        })
        toast.success(
          t('analysis.loadedRows', { count: result.rows.length, file: file.name })
        )
      } catch (err) {
        const msg = err?.message || t('analysis.parseFailed')
        setError(msg)
        toast.error(msg)
      } finally {
        setLoading(false)
      }
    },
    [resolveError, t, toast]
  )

  const onInputChange = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    handleFile(file)
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    handleFile(file)
  }

  const clear = () => {
    setRows(null)
    setReportMeta(null)
    setFileMeta(null)
    setError('')
  }

  return (
    <div className="space-y-6">
      <LoadingOverlay show={loading} />
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-md bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">
          CSV / XLS
        </span>
        <h1 className="page-title">📊 {t('analysis.title')}</h1>
      </div>

      <div className="card space-y-4 p-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {t('analysis.uploadTitle')}
          </h2>
          <p className="mt-1 text-sm text-slate-500">{t('analysis.uploadHint')}</p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
          }}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
            dragOver
              ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/30'
              : 'border-slate-300 bg-slate-50 hover:border-brand-400 dark:border-slate-600 dark:bg-slate-900/40'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={REPORT_ACCEPT}
            className="hidden"
            onChange={onInputChange}
          />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {t('analysis.dropzone')}
          </p>
          <p className="mt-1 text-xs text-slate-400">{t('analysis.acceptedTypes')}</p>
          {fileMeta && (
            <p className="mt-3 font-mono text-xs text-slate-500">
              {fileMeta.name} · {formatBytes(fileMeta.size)}
            </p>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-700">
            ⚠️ {error}
          </div>
        )}

        {rows && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t('analysis.loadedSummary', {
                count: rows.length,
                merchant: reportMeta?.merchantName || '—',
              })}
            </p>
            <button type="button" className="btn-secondary" onClick={clear}>
              {t('analysis.clear')}
            </button>
          </div>
        )}
      </div>

      {rows && reportMeta && <AnalysisDashboard rows={rows} meta={reportMeta} />}
    </div>
  )
}

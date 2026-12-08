/** User-facing hint when the database or auth provider is down. */
export const SERVICE_HINT =
  'The service is temporarily unavailable. Please try again in a few minutes.'

const SENSITIVE =
  /<!doctype|<html|<\/?[a-z][^>]{0,80}>|cloudflare|invalid ssl|error code 5\d\d|hibernation-pool|certificate|ssl routines|fetch failed|econnrefused|econnreset|enotfound|etimedout|eai_again|getaddrinfo|socket hang up|supabase|postgres|database_url|service_role|service role|password authentication|does not exist|self-signed|unable to verify|pgrst|authretryable|authunknown|connect timeout|^http\s+\d{3}$/i

export function isSensitiveErrorText(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  if (!text) return false
  if (text.length > 280) return true
  return SENSITIVE.test(text)
}

export function briefError(err) {
  const text = String(err?.message || err?.details || err || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return err?.code || err?.name || 'unknown'
  return text.slice(0, 180)
}

/** True when the failure is the database, Supabase, TLS, or the gateway — not a user mistake. */
export function isUpstreamOutage(err) {
  if (!err) return false
  const name = String(err.name || '')
  const status = Number(err.status || 0)
  if (name === 'AuthRetryableFetchError' || name === 'AuthUnknownError') return true
  if (status >= 500) return true
  return (
    isSensitiveErrorText(err.message) ||
    isSensitiveErrorText(err.details) ||
    isSensitiveErrorText(err.hint)
  )
}

export function publicClientMessage(err, fallback = SERVICE_HINT) {
  if (isUpstreamOutage(err)) return SERVICE_HINT
  const msg = String(err?.message || '').replace(/\s+/g, ' ').trim()
  if (!msg || isSensitiveErrorText(msg)) return fallback
  return msg
}

export function serviceUnavailable(res) {
  return res.status(503).json({
    error: 'SERVICE_UNAVAILABLE',
    message: SERVICE_HINT,
  })
}

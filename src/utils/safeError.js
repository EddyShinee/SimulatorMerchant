const SENSITIVE =
  /<!doctype|<html|<\/?[a-z][^>]{0,80}>|cloudflare|invalid ssl|error code 5\d\d|hibernation-pool|certificate|ssl routines|fetch failed|econnrefused|econnreset|enotfound|etimedout|supabase|postgres|database_url|service_role|service role|password authentication|does not exist|self-signed|pgrst|^http\s+\d{3}$/i

const USER_CODES = new Set([
  'EMAIL_NOT_CONFIRMED',
  'EMAIL_TAKEN',
  'INVALID_CREDENTIALS',
  'INVALID_EMAIL',
  'WEAK_PASSWORD',
  'RATE_LIMITED',
  'ACCOUNT_BLOCKED',
  'FEATURE_DISABLED',
  'DUPLICATE_MID',
  'INVALID_PASSWORD',
  'VAULT_LOCKED',
  'VAULT_NOT_FOUND',
  'NO_BIOMETRIC',
  'NOT_FOUND',
  'LAST_ADMIN',
  'SELF_BLOCK',
])

function isSensitive(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  if (!text) return false
  if (text.length > 280) return true
  return SENSITIVE.test(text)
}

/**
 * Message safe to render. Database, TLS, and gateway failures become a short hint.
 * `fallback` is the already-translated string used when the server sent nothing useful.
 */
export function safeApiMessage(err, t, fallback) {
  const data = err?.response?.data
  if (data && typeof data === 'object') {
    const raw = typeof data.message === 'string' ? data.message.trim() : ''
    if (
      USER_CODES.has(data.error) &&
      raw &&
      raw.length <= 400 &&
      !/<|>|<!doctype/i.test(raw)
    ) {
      return raw
    }
    if (
      data.error === 'SERVICE_UNAVAILABLE' ||
      data.error === 'STORE_UNAVAILABLE' ||
      isSensitive(raw)
    ) {
      return t('errors.serviceUnavailable')
    }
    if (raw) return raw
  }
  const local = typeof err?.message === 'string' ? err.message.trim() : ''
  if (
    local &&
    !isSensitive(local) &&
    !/^request failed with status code/i.test(local) &&
    local.length <= 280
  ) {
    return local
  }
  return fallback
}

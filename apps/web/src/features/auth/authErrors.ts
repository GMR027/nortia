import type { AuthError } from '@supabase/supabase-js'

/**
 * Convierte los errores de Supabase en claves de traducción amables.
 * La app nunca muestra el mensaje técnico original.
 */
export function mapAuthError(error: AuthError | null | undefined): string {
  if (!error) return 'errors:authUnknown'

  const code = (error.code ?? '').toLowerCase()
  const message = error.message.toLowerCase()

  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return 'errors:authInvalidCredentials'
  }

  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return 'errors:authEmailNotConfirmed'
  }

  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('already registered') ||
    message.includes('already exists')
  ) {
    return 'errors:authEmailExists'
  }

  if (
    code === 'weak_password' ||
    message.includes('password should be') ||
    message.includes('weak password')
  ) {
    return 'errors:authWeakPassword'
  }

  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    message.includes('rate limit')
  ) {
    return 'errors:authRateLimited'
  }

  if (message.includes('network') || message.includes('fetch')) {
    return 'errors:authNetwork'
  }

  return 'errors:authUnknown'
}

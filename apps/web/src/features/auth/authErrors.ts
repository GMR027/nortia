type FriendlyError = {
  code?: string | null
  message: string
}

/**
 * Convierte los errores de Supabase en claves de traducción amables.
 * La app nunca muestra el mensaje técnico original.
 */
export function mapAuthError(error: FriendlyError | null | undefined): string {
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

  if (
    code === 'mfa_verification_failed' ||
    code === 'mfa_verification_rejected' ||
    code === 'invalid_totp_code' ||
    message.includes('invalid totp')
  ) {
    return 'errors:authInvalidCode'
  }

  if (
    code === 'mfa_challenge_expired' ||
    code === 'otp_expired' ||
    message.includes('token has expired') ||
    message.includes('challenge has expired')
  ) {
    return 'errors:authCodeExpired'
  }

  if (
    code === 'mfa_recovery_codes_locked' ||
    message.includes('recovery code') && message.includes('locked')
  ) {
    return 'errors:authBackupLocked'
  }

  if (
    code === 'mfa_factor_not_found' ||
    code === 'mfa_recovery_codes_sole_factor' ||
    code === 'mfa_recovery_codes_verify_not_enabled' ||
    code === 'mfa_recovery_codes_enroll_not_enabled' ||
    message.includes('mfa')
  ) {
    return 'errors:authMfaUnavailable'
  }

  if (message.includes('network') || message.includes('fetch')) {
    return 'errors:authNetwork'
  }

  return 'errors:authUnknown'
}

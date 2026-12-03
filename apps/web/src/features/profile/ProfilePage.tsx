import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLocale, type Locale } from '@nortia/shared/i18n'
import { useAuth } from '../auth/AuthContext'
import { FormAlert } from '../auth/FormAlert'
import { FormField } from '../auth/FormField'
import { FullPageLoading } from '../../components/FullPageLoading'
import { SettingsNav } from '../settings/SettingsNav'
import { resizeAvatar } from './avatar'
import { supabase } from '../../lib/supabase'

const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'inline-flex min-h-12 items-center justify-center rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/

function initials(name: string, email: string): string {
  const source = name.trim() || email.split('@')[0] || 'N'
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

export function ProfilePage() {
  const { t } = useTranslation(['settings', 'auth', 'common', 'errors'])
  const { loading, user, profile, refreshProfile } = useAuth()
  const { locale, changeLocale } = useLocale()
  const avatarInputRef = useRef<HTMLInputElement>(null)

  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [selectedLocale, setSelectedLocale] = useState<Locale>(locale)
  const [avatarBlob, setAvatarBlob] = useState<Blob | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!profile) return
    setDisplayName(profile.display_name ?? '')
    setUsername(profile.username ?? '')
  }, [profile?.id, profile?.display_name, profile?.username])

  useEffect(() => {
    if (!avatarBlob) setAvatarPreview(profile?.avatar_url ?? null)
  }, [profile?.avatar_url, avatarBlob])

  useEffect(() => {
    setSelectedLocale(locale)
  }, [locale])

  useEffect(() => {
    return () => {
      if (avatarPreview?.startsWith('blob:')) URL.revokeObjectURL(avatarPreview)
    }
  }, [avatarPreview])

  if (loading || !profile || !user) return <FullPageLoading />

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setError(null)
    setNotice(null)

    try {
      const resized = await resizeAvatar(file)
      if (avatarPreview?.startsWith('blob:')) URL.revokeObjectURL(avatarPreview)
      setAvatarBlob(resized)
      setAvatarPreview(URL.createObjectURL(resized))
    } catch (avatarError) {
      const key =
        avatarError instanceof Error &&
        ['avatarType', 'avatarTooLarge', 'avatarError'].includes(avatarError.message)
          ? avatarError.message
          : 'avatarError'
      setError(`settings:${key}`)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setNotice(null)

    const cleanName = displayName.trim()
    const cleanUsername = username.trim().toLowerCase()

    if (!cleanName) {
      setError('settings:nameRequired')
      return
    }

    if (!USERNAME_PATTERN.test(cleanUsername)) {
      setError('settings:usernameInvalid')
      return
    }

    setBusy(true)

    try {
      const { data: available, error: usernameError } = await supabase.rpc(
        'username_available',
        { candidate: cleanUsername },
      )

      if (usernameError) {
        setError('settings:profileSaveError')
        return
      }

      if (!available) {
        setError('settings:usernameTaken')
        return
      }

      let avatarUrl = profile.avatar_url

      if (avatarBlob) {
        const path = `${user.id}/avatar.jpg`
        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(path, avatarBlob, {
            contentType: 'image/jpeg',
            upsert: true,
          })

        if (uploadError) {
          setError('settings:avatarError')
          return
        }

        const { data: publicUrl } = supabase.storage.from('avatars').getPublicUrl(path)
        avatarUrl = `${publicUrl.publicUrl}?v=${Date.now()}`
      }

      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          display_name: cleanName,
          username: cleanUsername,
          avatar_url: avatarUrl,
        })
        .eq('id', user.id)

      if (profileError) {
        setError(
          profileError.code === '23505'
            ? 'settings:usernameTaken'
            : 'settings:profileSaveError',
        )
        return
      }

      const { error: settingsError } = await supabase
        .from('user_settings')
        .update({ locale: selectedLocale })
        .eq('user_id', user.id)

      if (settingsError) {
        setError('settings:profileSaveError')
        return
      }

      if (selectedLocale !== locale) {
        await changeLocale(selectedLocale)
      }

      setAvatarBlob(null)
      await refreshProfile()
      setNotice('settings:profileSaved')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          to="/map"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('auth:backToMap')}
        </Link>

        <header className="mt-4">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('settings:profileTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:profileSubtitle')}
          </p>
        </header>

        <SettingsNav />

        <form onSubmit={handleSubmit} className="mt-6 grid gap-5" noValidate>
          {error ? <FormAlert message={t(error)} /> : null}
          {notice ? (
            <p
              role="status"
              className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base leading-snug text-success"
            >
              {t(notice)}
            </p>
          ) : null}

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
            <h2 className="text-title font-semibold leading-tight">
              {t('settings:avatarLabel')}
            </h2>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('settings:avatarHelp')}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-4">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt={t('settings:avatarLabel')}
                  className="size-24 rounded-full border border-map-border object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="grid size-24 place-items-center rounded-full bg-map-primary-strong text-title font-semibold text-mercedes-accent"
                >
                  {initials(displayName, user.email ?? '')}
                </span>
              )}

              <input
                ref={avatarInputRef}
                id="avatar-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => void handleAvatarChange(event)}
                disabled={busy}
              />
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => avatarInputRef.current?.click()}
                disabled={busy}
              >
                {t('settings:changePhoto')}
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
            <div className="grid gap-5">
              <FormField
                id="profile-name"
                label={t('settings:nameLabel')}
                value={displayName}
                onChange={setDisplayName}
                autoComplete="name"
                placeholder={t('settings:namePlaceholder')}
                disabled={busy}
              />

              <div>
                <FormField
                  id="profile-username"
                  label={t('settings:usernameLabel')}
                  value={username}
                  onChange={(value) =>
                    setUsername(value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24))
                  }
                  autoComplete="username"
                  placeholder={t('settings:usernamePlaceholder')}
                  hint={t('settings:usernameHint')}
                  disabled={busy}
                />
                <p className="mt-2 text-base leading-snug text-map-muted">
                  {t('settings:usernamePrivate')}
                </p>
              </div>

              <label className="grid gap-2">
                <span className="text-body font-medium text-map-text">
                  {t('settings:languageLabel')}
                </span>
                <select
                  value={selectedLocale}
                  onChange={(event) => setSelectedLocale(event.target.value as Locale)}
                  disabled={busy}
                  className="min-h-12 rounded-lg border border-map-border bg-map-primary-strong px-4 text-base text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <option value="es">{t('common:spanish')}</option>
                  <option value="en">{t('common:english')}</option>
                </select>
              </label>

              <button type="submit" className={primaryButtonClass} disabled={busy}>
                {busy ? t('settings:savingProfile') : t('settings:saveProfile')}
              </button>
            </div>
          </section>
        </form>
      </div>
    </main>
  )
}

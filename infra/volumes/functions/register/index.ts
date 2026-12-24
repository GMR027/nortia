import {
  anonClient,
  handleOptions,
  json,
  requireEnv,
  serviceClient,
} from '../_shared/http.ts'
import {
  latestActiveLegalDocs,
  recordLegalAcceptances,
} from '../_shared/legal.ts'

type RegisterBody = {
  email?: string
  password?: string
  locale?: string
  accepted_legal?: boolean
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

Deno.serve(async (request: Request) => {
  const options = handleOptions(request)
  if (options) return options

  if (request.method !== 'POST') {
    return json({ error: { code: 'method_not_allowed', message: 'Método no permitido.' } }, 405)
  }

  let body: RegisterBody
  try {
    body = (await request.json()) as RegisterBody
  } catch {
    return json({ error: { code: 'invalid_json', message: 'Petición inválida.' } }, 400)
  }

  const email = clean(body.email)
  const password = body.password ?? ''
  const locale = body.locale === 'en' ? 'en' : 'es'

  // Las mismas reglas que muestran la web y Android.
  const strongPassword =
    password.length >= 10 && /[A-Z]/.test(password) && /[0-9]/.test(password)

  if (email && !strongPassword) {
    return json({
      error: {
        code: 'weak_password',
        message:
          'La contraseña debe tener al menos 10 caracteres, una mayúscula y un número.',
      },
    })
  }

  if (!email) {
    return json({
      error: { code: 'invalid_fields', message: 'Revisa el correo y la contraseña.' },
    })
  }

  if (body.accepted_legal !== true) {
    return json({
      error: {
        code: 'legal_required',
        message: 'Debes aceptar los términos y la privacidad para crear la cuenta.',
      },
    })
  }

  try {
    const service = serviceClient()
    const legalDocuments = await latestActiveLegalDocs(service, [
      'terms',
      'privacy',
    ])

    if (legalDocuments.length < 2) {
      console.error('Faltan documentos legales activos')
      return json({
        error: {
          code: 'legal_missing',
          message: 'No pudimos preparar los documentos legales. Inténtalo más tarde.',
        },
      }, 500)
    }

    const { data, error } = await anonClient().auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${requireEnv('SITE_URL')}/verify`,
        data: { locale },
      },
    })

    if (error) {
      return json({
        error: {
          code: error.code ?? 'signup_failed',
          message: error.message,
        },
      })
    }

    const user = data.user
    const hasIdentity = (user?.identities?.length ?? 0) > 0

    if (user && hasIdentity) {
      try {
        await recordLegalAcceptances(service, user.id, legalDocuments, request)
      } catch (acceptanceError) {
        // La cuenta ya existe. useLegalCheck pedirá la aceptación al entrar.
        console.error('No se pudo guardar la aceptación legal', acceptanceError)
      }
    }

    return json({ user, session: data.session })
  } catch (error) {
    console.error('register falló', error)
    return json({
      error: {
        code: 'register_failed',
        message: 'No pudimos crear la cuenta. Inténtalo de nuevo.',
      },
    }, 500)
  }
})

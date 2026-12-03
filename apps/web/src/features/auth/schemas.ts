import { z } from 'zod'

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'emailRequired')
  .email('emailInvalid')

export const passwordSchema = z
  .string()
  .min(10, 'passwordMin')
  .regex(/[A-Z]/, 'passwordUpper')
  .regex(/[0-9]/, 'passwordNumber')

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'passwordRequired'),
})

export const forgotSchema = z.object({
  email: emailSchema,
})

export const resetSchema = z.object({
  password: passwordSchema,
})

export type RegisterValues = z.infer<typeof registerSchema>
export type LoginValues = z.infer<typeof loginSchema>
export type ForgotValues = z.infer<typeof forgotSchema>
export type ResetValues = z.infer<typeof resetSchema>

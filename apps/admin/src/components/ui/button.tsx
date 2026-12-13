import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60',
  {
    variants: {
      variant: {
        default:
          'bg-mercedes-accent text-accent-contrast hover:bg-mercedes-accent-soft',
        secondary:
          'border border-map-border bg-map-primary text-map-text hover:border-mercedes-blue-gray hover:bg-map-surface',
        ghost:
          'text-map-muted hover:bg-map-elevated hover:text-map-text',
        danger:
          'border border-danger/60 bg-danger/10 text-danger hover:bg-danger/20',
      },
      size: {
        default: 'min-h-11',
        sm: 'min-h-11 px-3 text-xs',
        icon: 'size-11 min-h-11 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export function Button({
  className,
  variant,
  size,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}

export { buttonVariants }

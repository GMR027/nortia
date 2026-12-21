type FinishFlagProps = {
  size?: number
  className?: string
}

/** Bandera a cuadros para marcar la llegada al destino. */
export function FinishFlag({ size = 24, className }: FinishFlagProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path
        d="M5.5 21V3.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect
        x="7"
        y="4"
        width="12"
        height="8"
        rx="1"
        fill="#f4f1e8"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M7.65 4.65h2.67v2.23H7.65V4.65Zm5.33 0h2.67v2.23h-2.67V4.65Zm-2.66 2.23h2.66v2.24h-2.66V6.88Zm5.33 0h2.66v2.24h-2.66V6.88ZM7.65 9.12h2.67v2.23H7.65V9.12Zm5.33 0h2.67v2.23h-2.67V9.12Z"
        fill="currentColor"
      />
    </svg>
  )
}

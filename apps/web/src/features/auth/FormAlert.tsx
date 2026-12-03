export function FormAlert({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-base leading-snug text-danger"
    >
      {message}
    </p>
  )
}

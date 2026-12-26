import { Component, type ErrorInfo, type ReactNode } from 'react'

type ErrorBoundaryProps = {
  children: ReactNode
  /** Qué mostrar en lugar de lo que falló. `null` lo oculta. */
  fallback: ReactNode | ((retry: () => void) => ReactNode)
  onError?: (error: unknown, componentStack?: string | null) => void
}

/** Evita que un error al dibujar deje toda la pantalla en blanco. */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    this.props.onError?.(error, info.componentStack)
  }

  private retry = () => this.setState({ failed: false })

  render() {
    if (!this.state.failed) return this.props.children
    const { fallback } = this.props
    return typeof fallback === 'function' ? fallback(this.retry) : fallback
  }
}

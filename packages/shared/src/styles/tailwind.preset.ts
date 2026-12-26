import type { Config } from 'tailwindcss'

type ThemeExtension = NonNullable<NonNullable<Config['theme']>['extend']>

/**
 * Traduce los tokens de design/DESIGN.md a clases de Tailwind.
 * Los valores reales están en src/styles/tokens.css.
 * En simple: convierte "navy" en la clase bg-map-primary.
 */
export const nortiaTheme: ThemeExtension = {
  colors: {
    'map-primary': 'var(--nortia-color-map-primary)',
    'map-primary-strong': 'var(--nortia-color-map-primary-strong)',
    'map-ink': 'var(--nortia-color-map-ink)',
    'map-surface': 'var(--nortia-color-map-surface)',
    'map-elevated': 'var(--nortia-color-map-elevated)',
    'map-border': 'var(--nortia-color-map-border)',
    'map-text': 'var(--nortia-color-map-text)',
    'map-muted': 'var(--nortia-color-map-muted)',
    'mercedes-accent': 'var(--nortia-color-mercedes-accent)',
    'mercedes-accent-soft': 'var(--nortia-color-mercedes-accent-soft)',
    'mercedes-blue-gray': 'var(--nortia-color-mercedes-blue-gray)',
    'mercedes-blue-gray-soft': 'var(--nortia-color-mercedes-blue-gray-soft)',
    'map-paper': 'var(--nortia-map-paper)',
    'map-water': 'var(--nortia-map-water)',
    'map-road': 'var(--nortia-map-road)',
    'map-road-border': 'var(--nortia-map-road-border)',
    'map-road-secondary': 'var(--nortia-map-road-secondary)',
    'map-route': 'var(--nortia-map-route)',
    'map-night': 'var(--nortia-map-night)',
    'map-night-water': 'var(--nortia-map-night-water)',
    'map-label': 'var(--nortia-map-label)',
    'ui-accent': 'var(--nortia-color-ui-accent)',
    focus: 'var(--nortia-color-focus)',
    success: 'var(--nortia-color-success)',
    warning: 'var(--nortia-color-warning)',
    danger: 'var(--nortia-color-danger)',
    'accent-contrast': 'var(--nortia-color-accent-contrast)',
  },
  fontFamily: {
    sans: ['Inter Variable', 'Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
  },
  fontSize: {
    caption: ['0.875rem', { lineHeight: '1.4' }],
    body: ['1rem', { lineHeight: '1.5' }],
    'body-lg': ['1.125rem', { lineHeight: '1.5' }],
    title: ['1.5rem', { lineHeight: '1.3' }],
    headline: ['2rem', { lineHeight: '1.2' }],
    display: ['2.5rem', { lineHeight: '1.1' }],
  },
  borderRadius: {
    'nortia-sm': 'var(--nortia-radius-sm)',
    nortia: 'var(--nortia-radius-md)',
    'nortia-lg': 'var(--nortia-radius-lg)',
    'nortia-xl': 'var(--nortia-radius-xl)',
  },
  boxShadow: {
    panel: 'var(--nortia-shadow-panel)',
    floating: 'var(--nortia-shadow-floating)',
  },
  transitionDuration: {
    fast: 'var(--nortia-duration-fast)',
    panel: 'var(--nortia-duration-panel)',
  },
}

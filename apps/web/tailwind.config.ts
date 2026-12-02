import type { Config } from 'tailwindcss'
import { nortiaTheme } from '../../packages/shared/src/styles/tailwind.preset'

export default {
  content: [
    './index.html',
    './src/**/*.{ts,tsx}',
    '../../packages/shared/src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: nortiaTheme,
  },
  plugins: [],
} satisfies Config

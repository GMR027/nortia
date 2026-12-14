import { useEffect, useState } from 'react'
import {
  detectEnvironment,
  sameEnvironment,
  type Environment,
} from '../../lib/environment'

export function useEnvironment(): Environment {
  const [environment, setEnvironment] = useState<Environment>(() =>
    detectEnvironment(),
  )

  useEffect(() => {
    const update = () => {
      const next = detectEnvironment()
      setEnvironment((current) =>
        sameEnvironment(current, next) ? current : next,
      )
    }

    const queries = [
      window.matchMedia('(display-mode: standalone)'),
      window.matchMedia('(display-mode: window-controls-overlay)'),
      window.matchMedia('(pointer: coarse)'),
    ]

    for (const query of queries) {
      query.addEventListener?.('change', update)
    }
    window.addEventListener('resize', update)
    update()

    return () => {
      for (const query of queries) {
        query.removeEventListener?.('change', update)
      }
      window.removeEventListener('resize', update)
    }
  }, [])

  return environment
}

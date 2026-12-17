import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import type { ActiveTravelMode } from '@nortia/shared'
import type { GpsMode } from './navigation'

type NavigationLayoutProps = {
  map: ReactNode
  junction: ReactNode | null
  junctionVisible: boolean
  fullscreen: boolean
  layout: 'top_bottom' | 'side_by_side'
  footer: ReactNode
  children: ReactNode
  gpsMode: GpsMode
  mode: ActiveTravelMode
}

const spring = { type: 'tween', ease: 'easeOut', duration: 0.22 } as const

export function NavigationLayout({
  map,
  junction,
  junctionVisible,
  fullscreen,
  layout,
  footer,
  children,
  gpsMode,
  mode,
}: NavigationLayoutProps) {
  const reduceMotion = useReducedMotion()
  const showJunction = junctionVisible && Boolean(junction)
  const split = showJunction && !fullscreen
  const transition = reduceMotion ? { duration: 0 } : spring
  const topBottom = split && layout === 'top_bottom'
  const sideBySide = split && layout === 'side_by_side'

  return (
    <main
      className="flex h-dvh w-full flex-col overflow-hidden bg-map-surface text-map-text"
      data-gps-mode={gpsMode}
      data-mode={mode}
      data-junction-layout={split ? layout : fullscreen ? 'fullscreen' : 'off'}
      data-junction-fullscreen={fullscreen ? 'true' : 'false'}
    >
      <div
        className={
          topBottom
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
            : 'flex min-h-0 flex-1 overflow-hidden'
        }
      >
        <div
          data-testid="navigation-map-area"
          className={`relative min-h-0 overflow-hidden ${
            sideBySide ? 'min-w-0 flex-1' : 'flex-1'
          }`}
        >
          {map}

          {showJunction && fullscreen ? (
            <AnimatePresence>
              <motion.div
                key="junction-fullscreen"
                initial={reduceMotion ? false : { opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={transition}
                className="absolute inset-0 z-20"
              >
                {junction}
              </motion.div>
            </AnimatePresence>
          ) : null}

          {children}
        </div>

        {split ? (
          <AnimatePresence>
            <motion.div
              key={topBottom ? 'junction-top-bottom' : 'junction-side'}
              initial={
                reduceMotion
                  ? false
                  : topBottom
                    ? { y: 34, opacity: 0 }
                    : { x: 36, opacity: 0 }
              }
              animate={{ y: 0, x: 0, opacity: 1 }}
              exit={topBottom ? { y: 34, opacity: 0 } : { x: 36, opacity: 0 }}
              transition={transition}
              className={
                topBottom
                  ? 'h-[38dvh] min-h-[11rem] max-h-[62%] shrink-0 border-t border-map-border bg-map-primary-strong'
                  : 'w-[38%] min-w-[18rem] shrink-0 border-l border-map-border bg-map-primary-strong'
              }
            >
              {junction}
            </motion.div>
          </AnimatePresence>
        ) : null}
      </div>

      {footer}
    </main>
  )
}

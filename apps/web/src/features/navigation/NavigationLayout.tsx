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

  return (
    <main
      className="flex h-dvh w-full flex-col overflow-hidden bg-map-surface text-map-text"
      data-gps-mode={gpsMode}
      data-mode={mode}
      data-junction-layout={split ? layout : fullscreen ? 'fullscreen' : 'off'}
      data-junction-fullscreen={fullscreen ? 'true' : 'false'}
    >
      <div
        data-testid="navigation-map-area"
        className="relative min-h-0 flex-1 overflow-hidden"
      >
        <div className="absolute inset-0">{map}</div>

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
                  ? 'absolute inset-x-0 bottom-0 z-10 h-[32dvh] min-h-[10rem] max-h-[56%] overflow-hidden rounded-t-2xl border-t border-map-border bg-map-primary-strong shadow-[0_-12px_30px_rgba(0,0,0,.28)]'
                  : 'absolute bottom-2 right-2 top-2 z-10 w-[34%] min-w-[16rem] overflow-hidden rounded-2xl border border-map-border bg-map-primary-strong shadow-[0_12px_30px_rgba(0,0,0,.32)]'
              }
            >
              {junction}
            </motion.div>
          </AnimatePresence>
        ) : null}

        {children}
      </div>

      {footer}
    </main>
  )
}

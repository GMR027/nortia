import { AnimatePresence, motion } from 'framer-motion'
import type { ComponentProps } from 'react'
import { ManeuverScene } from './ManeuverScene'

const ZOOM_SECONDS = 0.28

/**
 * Enlaza las etapas del acercamiento: la nueva captura aparece sobre la
 * anterior, que crece un poco para que se lea como un acercamiento.
 */
export function ManeuverSceneStack(props: ComponentProps<typeof ManeuverScene>) {
  const transition = {
    duration: props.reduceMotion ? 0 : ZOOM_SECONDS,
    ease: 'easeOut',
  } as const

  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={props.capture.key}
        className="absolute inset-0"
        initial={{ opacity: 0, scale: 0.94, zIndex: 1 }}
        animate={{ opacity: 1, scale: 1, zIndex: 1 }}
        exit={{ scale: 1.14, zIndex: 0 }}
        transition={{ ...transition, zIndex: { duration: 0 } }}
      >
        <ManeuverScene {...props} />
      </motion.div>
    </AnimatePresence>
  )
}

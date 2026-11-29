import { useLayoutEffect, useRef } from 'react'
import { m, useIsPresent } from 'motion/react'
import { useMotionTiming } from '../motion.js'

export default function ModalSurface({
  children,
  onClose,
  busy = false,
  drawer = false,
  className = '',
  ...props
}) {
  const ref = useRef(null)
  const present = useIsPresent()
  const timing = useMotionTiming()

  useLayoutEffect(() => {
    const element = ref.current
    const trigger = document.activeElement
    const overflow = document.body.style.overflow
    element.showModal()
    element
      .querySelector('[data-initial-focus]')
      ?.focus({ preventScroll: true })
    document.body.style.overflow = 'hidden'
    return () => {
      element.close()
      document.body.style.overflow = overflow
      const canRestore =
        trigger?.isConnected &&
        trigger !== document.body &&
        trigger.getClientRects().length > 0 &&
        !trigger.matches(':disabled') &&
        !trigger.closest('[inert]')
      const destination = canRestore
        ? trigger
        : document.querySelector(drawer ? '.dock .brand' : '.add-product')
      destination?.focus({ preventScroll: true })
    }
  }, [drawer])

  const closed = drawer
    ? { opacity: 0, x: '-100%' }
    : { opacity: 0, scale: 0.97, y: 12 }
  return (
    <m.dialog
      {...props}
      ref={ref}
      className={`glass modal-surface ${className}`}
      data-leaving={!present || undefined}
      initial={timing.reduced ? false : closed}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
      exit={{ ...closed, transition: timing.exit }}
      transition={timing.dialog}
      onCancel={(event) => {
        event.preventDefault()
        if (present && !busy) onClose()
      }}
      onClick={(event) => {
        if (!present || busy || event.target !== event.currentTarget) return
        const { left, right, top, bottom } =
          event.currentTarget.getBoundingClientRect()
        if (
          event.clientX < left ||
          event.clientX > right ||
          event.clientY < top ||
          event.clientY > bottom
        )
          onClose()
      }}
    >
      {children}
    </m.dialog>
  )
}

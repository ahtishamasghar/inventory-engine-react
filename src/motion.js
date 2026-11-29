import { useSyncExternalStore } from 'react'

const preference =
  typeof window !== 'undefined'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null
function subscribe(callback) {
  preference?.addEventListener('change', callback)
  return () => preference?.removeEventListener('change', callback)
}
const prefersReduced = () => Boolean(preference?.matches)

const ease = [0.22, 1, 0.36, 1]
const tween = (duration) => ({ duration, ease })
const timing = {
  dock: { type: 'spring', visualDuration: 0.4, bounce: 0.08 },
  dialog: tween(0.35),
  exit: tween(0.22),
  row: tween(0.3),
  remove: tween(0.25),
  counter: tween(0.6),
  toast: tween(0.35),
}
const standard = { ...timing, reduced: false }
const instant = {
  ...Object.fromEntries(
    Object.keys(timing).map((key) => [key, { duration: 0 }]),
  ),
  reduced: true,
}

export function useMotionTiming() {
  return useSyncExternalStore(subscribe, prefersReduced, () => false)
    ? instant
    : standard
}

export const page = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.045 } },
}
export const rise = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: tween(0.42) },
}

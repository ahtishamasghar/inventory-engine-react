import { useEffect } from 'react'
import { animate, m, useMotionValue, useTransform } from 'motion/react'
import { number } from '../domain.js'
import { useMotionTiming } from '../motion.js'

export default function AnimatedNumber({ value, testId, suffix = '' }) {
  const timing = useMotionTiming()
  const counter = useMotionValue(value ?? 0)
  const display = useTransform(
    counter,
    (latest) => number(Math.round(latest)) + suffix,
  )
  useEffect(() => {
    if (value == null) return
    if (!timing.counter.duration) {
      counter.set(value)
      return
    }
    const animation = animate(counter, value, timing.counter)
    return () => animation.stop()
  }, [counter, value, timing])
  if (value == null) return <span data-testid={testId}>—</span>
  return (
    <>
      <span className="sr-only">
        {number(value)}
        {suffix}
      </span>
      <m.span aria-hidden="true" data-testid={testId}>
        {display}
      </m.span>
    </>
  )
}

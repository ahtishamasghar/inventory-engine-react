import { ArrowUpRight, ChartNoAxesCombined, ScanLine } from 'lucide-react'
import { m } from 'motion/react'
import { number } from '../domain.js'
import { rise, useMotionTiming } from '../motion.js'
import AnimatedNumber from './AnimatedNumber.jsx'

export default function StockInsights({ stats, loading, onLowest }) {
  const healthy = stats ? stats.products - stats.low : 0
  const percent = stats?.products
    ? Math.round((healthy / stats.products) * 100)
    : null
  const timing = useMotionTiming()
  return (
    <m.section
      variants={rise}
      className="insights-grid"
      aria-label="Inventory insights"
    >
      <article className="glass insight-card">
        <h2>
          <ChartNoAxesCombined size={18} /> Stock health
        </h2>
        <div className="health-summary">
          <strong>
            <AnimatedNumber value={percent} suffix="%" />
          </strong>
          <span>
            {percent != null
              ? 'above minimum stock'
              : stats
                ? 'Add products to see stock health'
                : 'Connect to see stock health'}
          </span>
        </div>
        <div
          className={`health-track${percent == null ? ' empty' : ''}`}
          role="img"
          aria-label={
            percent != null
              ? `${healthy} products above minimum stock, ${stats.low} at or below minimum stock`
              : 'No stock data available'
          }
        >
          <m.span
            initial={false}
            animate={{ scaleX: (percent ?? 0) / 100 }}
            transition={timing.counter}
          />
        </div>
        <div className="health-legend">
          <span>
            <i />
            {stats ? number(healthy) : '—'} above minimum
          </span>
          <span>
            <i />
            {stats ? number(stats.low) : '—'} need attention
          </span>
        </div>
      </article>
      <article className="glass insight-card review-card">
        <h2>
          <ScanLine size={18} /> Stock review
        </h2>
        <p>Find the product with the fewest units to review its stock level.</p>
        <button className="text-button" onClick={onLowest} disabled={loading}>
          Check Lowest Stock <ArrowUpRight size={15} />
        </button>
      </article>
    </m.section>
  )
}

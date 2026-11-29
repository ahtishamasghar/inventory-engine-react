import {
  ArrowUpRight,
  Boxes,
  Layers3,
  Package,
  TriangleAlert,
} from 'lucide-react'
import { m } from 'motion/react'
import { rise } from '../motion.js'
import AnimatedNumber from './AnimatedNumber.jsx'

const cards = [
  {
    key: 'products',
    testId: 'total-products',
    label: 'Total Products',
    description: 'Distinct products in your catalog',
    icon: Package,
  },
  {
    key: 'stock',
    testId: 'total-stock',
    label: 'Total Stock',
    description: 'Units across your inventory',
    icon: Boxes,
  },
  {
    key: 'low',
    testId: 'low-stock',
    label: 'Low Stock Products',
    description: 'At or below minimum stock',
    icon: TriangleAlert,
  },
  {
    key: 'categories',
    label: 'Categories',
    description: 'Distinct inventory categories',
    icon: Layers3,
  },
]

export default function Dashboard({ stats, loading, stale, onLowStock }) {
  return (
    <m.section
      variants={rise}
      className="stats-grid"
      aria-label={`Inventory statistics${stale ? ' — last successful snapshot' : ''}`}
    >
      {cards.map(({ key, testId, label, description, icon: Icon }) => (
        <article className={`glass stat-card stat-${key}`} key={key}>
          <div className="stat-top">
            <span className="stat-icon">
              <Icon size={19} strokeWidth={1.8} />
            </span>
            <h2>{label}</h2>
            {key === 'low' && (
              <button
                className="stat-link"
                aria-label="View low stock products"
                onClick={onLowStock}
                disabled={!stats}
              >
                <ArrowUpRight size={16} />
              </button>
            )}
          </div>
          <strong className={loading && !stats ? 'stat-pending' : undefined}>
            <AnimatedNumber value={stats?.[key]} testId={testId} />
          </strong>
          <p>{description}</p>
        </article>
      ))}
    </m.section>
  )
}

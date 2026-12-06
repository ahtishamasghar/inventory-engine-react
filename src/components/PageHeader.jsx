import { Clock3 } from 'lucide-react'
import { m } from 'motion/react'
import { rise } from '../motion.js'

export default function PageHeader({ title, updated, error, badge }) {
  return (
    <m.div className="page-heading" variants={rise}>
      <div className="page-heading-title">
        <h1>{title}</h1>
        {badge && <span className="department-pill">{badge}</span>}
      </div>
      {updated && (
        <span className="sync-time">
          <Clock3 size={14} />
          {error ? 'Last successful sync' : 'Last synced'}{' '}
          <time dateTime={updated.toISOString()}>
            {updated.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </time>
        </span>
      )}
    </m.div>
  )
}

import { ArrowRight, Layers } from 'lucide-react'
import { m } from 'motion/react'
import { rise } from '../motion.js'
import AnimatedNumber from './AnimatedNumber.jsx'
import PageHeader from './PageHeader.jsx'

export default function DepartmentScaffold({
  meta,
  milestone,
  metrics,
  capabilities,
  workflowNote,
  actions,
  updated,
  error,
  onNavigate,
}) {
  const Icon = meta.icon
  return (
    <>
      <PageHeader
        title={meta.label}
        badge={milestone}
        updated={updated}
        error={error}
      />
      <m.section
        variants={rise}
        className="stats-grid"
        aria-label={`${meta.label} summary`}
      >
        {metrics.map(
          ({ key, label, description, value, icon: MetricIcon }) => (
            <article className="glass stat-card" key={key}>
              <div className="stat-top">
                <span className="stat-icon">
                  <MetricIcon size={19} strokeWidth={1.8} />
                </span>
                <h2>{label}</h2>
              </div>
              <strong>
                {value !== undefined ? <AnimatedNumber value={value} /> : '—'}
              </strong>
              <p>{description}</p>
            </article>
          ),
        )}
      </m.section>
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="department-overview-heading"
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <Icon size={19} />
            </span>
            <div>
              <h2 id="department-overview-heading">{meta.label} Workspace</h2>
              <p className="showing-summary">{meta.description}</p>
            </div>
          </div>
          {actions?.length > 0 && (
            <div className="department-actions">
              {actions.map(({ label, target, primary }) => (
                <button
                  key={target}
                  type="button"
                  className={`button ${primary ? 'primary' : 'secondary'}`}
                  onClick={() => onNavigate(target)}
                >
                  {label}
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
          )}
        </div>
        {workflowNote && (
          <div className="department-note">
            <Layers size={16} aria-hidden="true" />
            <span>{workflowNote}</span>
          </div>
        )}
        <div className="capability-grid">
          {capabilities.map(({ title, detail, tag }) => (
            <article className="capability-item" key={title}>
              <div className="capability-head">
                <h3>{title}</h3>
                {tag && <span className="capability-tag">{tag}</span>}
              </div>
              <p>{detail}</p>
            </article>
          ))}
        </div>
      </m.section>
    </>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, History } from 'lucide-react'
import { m } from 'motion/react'
import { number } from '../domain.js'
import { rise } from '../motion.js'
import PageHeader from '../components/PageHeader.jsx'

const DEPARTMENTS = [
  ['', 'All departments'],
  ['inventory', 'Inventory'],
  ['system', 'System'],
  ['receiving', 'Receiving'],
  ['verification', 'Verification'],
]

export default function ActivityHistoryPage({ api }) {
  const [page, setPage] = useState(1)
  const [department, setDepartment] = useState('')
  const [entityType, setEntityType] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const requestRef = useRef(null)

  const loadActivity = useCallback(
    async (nextPage = page, nextDepartment = department, nextEntity = entityType) => {
      requestRef.current?.abort()
      const controller = new AbortController()
      requestRef.current = controller
      setLoading(true)
      setError('')
      try {
        const result = await api.activity.list(
          {
            page: nextPage,
            limit: 15,
            department: nextDepartment,
            entityType: nextEntity,
          },
          controller.signal,
        )
        if (!controller.signal.aborted) setData(result)
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    },
    [api, department, entityType, page],
  )

  useEffect(() => {
    loadActivity(page, department, entityType)
    return () => requestRef.current?.abort()
  }, [loadActivity, page, department, entityType])

  const items = data?.activity || []
  const pagination = data?.pagination || {
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 0,
  }

  return (
    <>
      <PageHeader title="Activity History" error={error} />
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="activity-heading"
        aria-busy={loading}
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <History size={19} />
            </span>
            <div>
              <h2 id="activity-heading">Audit Feed</h2>
              <p className="showing-summary">
                {loading
                  ? 'Loading…'
                  : data === null
                    ? '— events'
                    : `${number(pagination.total)} ${pagination.total === 1 ? 'event' : 'events'}`}
              </p>
            </div>
          </div>
          <div className="activity-filters">
            <select
              aria-label="Filter by department"
              value={department}
              onChange={(event) => {
                setPage(1)
                setDepartment(event.target.value)
              }}
            >
              {DEPARTMENTS.map(([value, label]) => (
                <option key={value || 'all'} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by entity type"
              value={entityType}
              onChange={(event) => {
                setPage(1)
                setEntityType(event.target.value)
              }}
            >
              <option value="">All entities</option>
              <option value="supplier">Supplier</option>
              <option value="sku">SKU</option>
              <option value="shipment">Shipment</option>
              <option value="shipment_carton">Carton</option>
              <option value="settings">Settings</option>
            </select>
          </div>
        </div>

        {error && data !== null && (
          <div
            className="inline-error"
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <span>{error}</span>
            <button
              type="button"
              className="button small secondary"
              disabled={loading}
              onClick={() => loadActivity(page, department, entityType)}
            >
              Retry
            </button>
          </div>
        )}

        {loading && data === null ? (
          <div className="loading-state" role="status">
            <h3>Loading activity history</h3>
            <p>Fetching audit records from SQLite.</p>
          </div>
        ) : error && data === null ? (
          <div className="empty-state" role="alert">
            <span className="empty-icon">
              <History size={25} strokeWidth={1.6} />
            </span>
            <h3>Could not load activity history</h3>
            <p>{error}</p>
            <button
              type="button"
              className="button small primary"
              disabled={loading}
              onClick={() => loadActivity(page, department, entityType)}
            >
              Retry
            </button>
          </div>
        ) : items.length > 0 ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Timestamp</th>
                    <th scope="col">Department</th>
                    <th scope="col">Action</th>
                    <th scope="col">Entity</th>
                    <th scope="col">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((entry) => (
                    <tr key={entry.id}>
                      <td className="muted">{entry.createdAt}</td>
                      <td>
                        <span className="capability-tag">
                          {entry.department}
                        </span>
                      </td>
                      <td>
                        <code>{entry.action}</code>
                      </td>
                      <td>
                        {entry.entityType}
                        {entry.entityId != null ? ` #${entry.entityId}` : ''}
                      </td>
                      <td>{entry.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span>
                Page {pagination.page} of {Math.max(1, pagination.totalPages)}
              </span>
              <div className="department-actions">
                <button
                  type="button"
                  className="button small secondary"
                  disabled={loading || pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={15} />
                  Previous
                </button>
                <button
                  type="button"
                  className="button small secondary"
                  disabled={
                    loading || pagination.page >= pagination.totalPages
                  }
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <span className="empty-icon">
              <History size={25} strokeWidth={1.6} />
            </span>
            <h3>No activity recorded</h3>
            <p>
              Actions such as supplier updates and settings changes will appear
              here.
            </p>
          </div>
        )}
      </m.section>
    </>
  )
}

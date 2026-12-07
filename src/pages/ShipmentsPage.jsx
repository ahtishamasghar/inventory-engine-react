import { useCallback, useEffect, useRef, useState } from 'react'
import { Eye, Plus, Truck } from 'lucide-react'
import { m } from 'motion/react'
import { number } from '../domain.js'
import { rise } from '../motion.js'
import PageHeader from '../components/PageHeader.jsx'
import ShipmentDetailModal from '../components/ShipmentDetailModal.jsx'
import ShipmentForm from '../components/ShipmentForm.jsx'

const STATUS_FILTERS = [
  ['', 'All statuses'],
  ['expected', 'Expected'],
  ['partially_received', 'Partially received'],
  ['received', 'Received'],
  ['partially_verified', 'Partially verified'],
  ['verified', 'Verified'],
  ['discrepancy', 'Discrepancy'],
  ['cancelled', 'Cancelled'],
]

export default function ShipmentsPage({ api, workspace, onNotice }) {
  const [shipments, setShipments] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [suppliers, setSuppliers] = useState([])
  const [skus, setSkus] = useState([])
  const [detail, setDetail] = useState(null)
  const requestRef = useRef(null)

  const loadShipments = useCallback(
    async (status = statusFilter) => {
      requestRef.current?.abort()
      const controller = new AbortController()
      requestRef.current = controller
      setLoading(true)
      setError('')
      try {
        const list = await api.shipments.list(status, controller.signal)
        if (!controller.signal.aborted) setShipments(list)
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    },
    [api, statusFilter],
  )

  useEffect(() => {
    loadShipments(statusFilter)
    return () => requestRef.current?.abort()
  }, [loadShipments, statusFilter])

  async function openCreate() {
    setError('')
    try {
      const [supList, skuList] = await Promise.all([
        api.suppliers.list(),
        api.skus.list(),
      ])
      setSuppliers(supList)
      setSkus(skuList)
      setCreating(true)
    } catch (err) {
      setError(err.message)
    }
  }

  async function createShipment(payload) {
    const created = await api.shipments.create(payload)
    setCreating(false)
    onNotice({
      message: `Shipment ${created.shipment.referenceCode} created with ${created.cartons.length} carton(s).`,
    })
    await loadShipments(statusFilter)
  }

  async function inspectShipment(id) {
    try {
      const result = await api.shipments.get(id)
      setDetail(result)
    } catch (err) {
      setError(err.message)
    }
  }

  async function cancelShipment(id) {
    const updated = await api.shipments.cancel(id)
    setDetail(updated)
    onNotice({
      message: `Shipment ${updated.shipment.referenceCode} cancelled.`,
    })
    await loadShipments(statusFilter)
  }

  return (
    <>
      <PageHeader title="Shipments" error={error} />
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="shipments-heading"
        aria-busy={loading}
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <Truck size={19} />
            </span>
            <div>
              <h2 id="shipments-heading">Inbound Shipments</h2>
              <p className="showing-summary">
                {loading
                  ? 'Loading…'
                  : shipments === null
                    ? '— shipments'
                    : `${number(shipments.length)} ${shipments.length === 1 ? 'shipment' : 'shipments'}`}
              </p>
            </div>
          </div>
          <div className="department-actions">
            <div className="activity-filters">
              <select
                aria-label="Filter shipments by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                {STATUS_FILTERS.map(([val, label]) => (
                  <option key={val || 'all'} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="button primary"
              onClick={openCreate}
            >
              <Plus size={17} />
              Create Shipment
            </button>
          </div>
        </div>

        {error && shipments !== null && (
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
              onClick={() => loadShipments(statusFilter)}
            >
              Retry
            </button>
          </div>
        )}

        {loading && shipments === null ? (
          <div className="loading-state" role="status">
            <h3>Loading shipments</h3>
            <p>Fetching inbound deliveries from SQLite.</p>
          </div>
        ) : error && shipments === null ? (
          <div className="empty-state" role="alert">
            <span className="empty-icon">
              <Truck size={25} strokeWidth={1.6} />
            </span>
            <h3>Could not load shipments</h3>
            <p>{error}</p>
            <button
              type="button"
              className="button small primary"
              disabled={loading}
              onClick={() => loadShipments(statusFilter)}
            >
              Retry
            </button>
          </div>
        ) : shipments && shipments.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Reference</th>
                  <th scope="col">Supplier</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="numeric">
                    Cartons
                  </th>
                  <th scope="col" className="numeric">
                    Received / Expected
                  </th>
                  <th scope="col" className="numeric">
                    Approved
                  </th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shipments.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.referenceCode}</strong>{' '}
                      <span className="muted">#{s.id}</span>
                    </td>
                    <td>{s.supplierName}</td>
                    <td>
                      <span className="capability-tag">{s.status}</span>
                    </td>
                    <td className="numeric">{number(s.cartonCount)}</td>
                    <td className="numeric">
                      {number(s.receivedQty)} / {number(s.expectedQty)}
                    </td>
                    <td className="numeric">{number(s.approvedQty)}</td>
                    <td>
                      <button
                        type="button"
                        className="button small secondary"
                        aria-label={`Inspect Shipment: ${s.referenceCode}`}
                        onClick={() => inspectShipment(s.id)}
                      >
                        <Eye size={14} />
                        Cartons
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-icon">
              <Truck size={25} strokeWidth={1.6} />
            </span>
            <h3>No inbound shipments found</h3>
            <p>
              Create a shipment from a registered supplier and product SKU to
              generate physical cartons.
            </p>
            <button
              type="button"
              className="button primary"
              onClick={openCreate}
            >
              <Plus size={16} />
              Create Shipment
            </button>
          </div>
        )}
      </m.section>

      {creating && (
        <ShipmentForm
          suppliers={suppliers}
          products={workspace.all || []}
          skus={skus}
          onClose={() => setCreating(false)}
          onSave={createShipment}
        />
      )}

      {detail && (
        <ShipmentDetailModal
          detail={detail}
          onClose={() => setDetail(null)}
          onCancel={cancelShipment}
        />
      )}
    </>
  )
}

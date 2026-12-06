import { useState } from 'react'
import { LoaderCircle, XCircle } from 'lucide-react'
import Dialog from './Dialog.jsx'
import { number } from '../domain.js'

export default function ShipmentDetailModal({ detail, onClose, onCancel }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const { shipment, cartons = [] } = detail
  const hasProgress = cartons.some(
    (c) =>
      c.receivedQty > 0 ||
      c.approvedQty > 0 ||
      c.rejectedQty > 0 ||
      c.discrepantQty > 0,
  )
  const canCancel =
    shipment.status !== 'cancelled' &&
    shipment.status !== 'closed' &&
    !hasProgress

  async function handleCancel() {
    setBusy(true)
    setError('')
    try {
      await onCancel(shipment.id)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Dialog
      title={shipment.referenceCode}
      eyebrow={`Shipment #${shipment.id} · ${shipment.supplierName}`}
      onClose={onClose}
      busy={busy}
    >
      <p className="dialog-description">
        Status: <span className="capability-tag">{shipment.status}</span>
        {shipment.notes ? ` · ${shipment.notes}` : ''}
      </p>

      <div className="table-wrap" style={{ maxHeight: '320px' }}>
        <table>
          <thead>
            <tr>
              <th scope="col">Carton UID</th>
              <th scope="col">SKU</th>
              <th scope="col" className="numeric">
                Expected
              </th>
              <th scope="col" className="numeric">
                Received
              </th>
              <th scope="col" className="numeric">
                Approved
              </th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {cartons.map((c) => (
              <tr key={c.id}>
                <td>
                  <code>{c.cartonUid}</code>
                </td>
                <td>{c.skuCode}</td>
                <td className="numeric">{number(c.expectedQty)}</td>
                <td className="numeric">{number(c.receivedQty)}</td>
                <td className="numeric">{number(c.approvedQty)}</td>
                <td>
                  <span className="capability-tag">
                    {c.receivingStatus} / {c.verificationStatus}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}

      <div className="dialog-footer">
        {canCancel && (
          <button
            type="button"
            className="button danger"
            onClick={handleCancel}
            disabled={busy}
          >
            {busy ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <XCircle size={15} />
            )}
            {busy ? 'Cancelling…' : 'Cancel Shipment'}
          </button>
        )}
        <button
          type="button"
          className="button primary"
          onClick={onClose}
          disabled={busy}
          data-initial-focus
        >
          Close
        </button>
      </div>
    </Dialog>
  )
}

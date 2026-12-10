import { useState } from 'react'
import { ArrowRight, LoaderCircle, Plus, Trash2 } from 'lucide-react'
import Dialog from './Dialog.jsx'

export default function ShipmentForm({
  suppliers,
  products,
  skus,
  onClose,
  onSave,
}) {
  const [referenceCode, setReferenceCode] = useState('')
  const [supplierId, setSupplierId] = useState(
    suppliers?.[0]?.id != null ? String(suppliers[0].id) : '',
  )
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState([
    {
      skuId: skus?.[0]?.id != null ? String(skus[0].id) : '',
      expectedQty: '10',
      cartonCount: '1',
    },
  ])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const productById = new Map((products || []).map((p) => [p.id, p]))
  const skuById = new Map((skus || []).map((s) => [s.id, s]))

  function updateItem(index, patch) {
    setItems((current) =>
      current.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    )
  }

  async function submit(event) {
    event.preventDefault()
    if (!referenceCode.trim()) {
      setError('Enter a shipment reference code.')
      return
    }
    if (!supplierId) {
      setError('Select a supplier.')
      return
    }
    const parsedItems = []
    for (const row of items) {
      const sku = skuById.get(Number(row.skuId))
      const expectedQty = Number(row.expectedQty)
      const cartonCount = Number(row.cartonCount)
      if (!sku) {
        setError('Select a valid SKU for every line item.')
        return
      }
      if (!Number.isInteger(expectedQty) || expectedQty <= 0) {
        setError('Expected quantity must be a positive whole number.')
        return
      }
      if (
        !Number.isInteger(cartonCount) ||
        cartonCount <= 0 ||
        cartonCount > expectedQty
      ) {
        setError('Carton count must be between 1 and expected quantity.')
        return
      }
      parsedItems.push({
        productId: sku.productId,
        skuId: sku.id,
        expectedQty,
        cartonCount,
      })
    }

    setBusy(true)
    setError('')
    try {
      await onSave({
        referenceCode: referenceCode.trim(),
        supplierId: Number(supplierId),
        notes: notes.trim(),
        items: parsedItems,
      })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Dialog
      title="Create Inbound Shipment"
      eyebrow="Shipments / New delivery"
      onClose={onClose}
      busy={busy}
    >
      <p className="dialog-description">
        Each line item generates permanent physical cartons with unique IDs and
        QR codes.
      </p>
      <form onSubmit={submit} noValidate>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="shipment-ref">Reference Code</label>
            <input
              id="shipment-ref"
              type="text"
              placeholder="e.g. SHP-2026-001"
              value={referenceCode}
              disabled={busy}
              data-initial-focus
              onChange={(e) => setReferenceCode(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="shipment-supplier">Supplier</label>
            <select
              id="shipment-supplier"
              value={supplierId}
              disabled={busy}
              onChange={(e) => setSupplierId(e.target.value)}
            >
              <option value="">Select supplier…</option>
              {(suppliers || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="shipment-notes">Notes (optional)</label>
            <input
              id="shipment-notes"
              type="text"
              placeholder="e.g. Dock B morning delivery"
              value={notes}
              disabled={busy}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <div className="shipment-items-editor">
          <div className="shipment-items-head">
            <strong>Line Items</strong>
            <button
              type="button"
              className="button small secondary"
              disabled={busy || !skus?.length}
              onClick={() =>
                setItems((c) => [
                  ...c,
                  {
                    skuId: skus?.[0]?.id != null ? String(skus[0].id) : '',
                    expectedQty: '10',
                    cartonCount: '1',
                  },
                ])
              }
            >
              <Plus size={14} />
              Add Item
            </button>
          </div>
          {items.map((item, idx) => (
            <div className="shipment-item-row" key={idx}>
              <select
                aria-label={`Line item ${idx + 1} SKU`}
                value={item.skuId}
                disabled={busy}
                onChange={(e) => updateItem(idx, { skuId: e.target.value })}
              >
                <option value="">Select SKU…</option>
                {(skus || []).map((sku) => {
                  const prod = productById.get(sku.productId)
                  return (
                    <option key={sku.id} value={sku.id}>
                      {sku.skuCode} ({prod ? prod.name : `#${sku.productId}`})
                    </option>
                  )
                })}
              </select>
              <div className="shipment-item-field">
                <label htmlFor={`shipment-item-qty-${idx}`}>
                  Quantity (Units)
                </label>
                <input
                  id={`shipment-item-qty-${idx}`}
                  aria-label={`Line item ${idx + 1} expected quantity`}
                  type="number"
                  min={1}
                  placeholder="Qty"
                  value={item.expectedQty}
                  disabled={busy}
                  onChange={(e) =>
                    updateItem(idx, { expectedQty: e.target.value })
                  }
                />
              </div>
              <div className="shipment-item-field">
                <label htmlFor={`shipment-item-cartons-${idx}`}>
                  Number of Cartons
                </label>
                <input
                  id={`shipment-item-cartons-${idx}`}
                  aria-label={`Line item ${idx + 1} carton count`}
                  type="number"
                  min={1}
                  placeholder="Cartons"
                  value={item.cartonCount}
                  disabled={busy}
                  onChange={(e) =>
                    updateItem(idx, { cartonCount: e.target.value })
                  }
                />
              </div>
              {items.length > 1 && (
                <button
                  type="button"
                  className="icon-button delete-button"
                  aria-label={`Remove line item ${idx + 1}`}
                  onClick={() =>
                    setItems((c) => c.filter((_, i) => i !== idx))
                  }
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>

        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}

        <div className="dialog-footer">
          <button
            type="button"
            className="button secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={busy}>
            {busy && <LoaderCircle size={16} className="spin" />}
            {busy ? 'Creating…' : 'Create Shipment'}
            {!busy && <ArrowRight size={15} />}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

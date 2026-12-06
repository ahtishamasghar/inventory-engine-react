import { useState } from 'react'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import Dialog from './Dialog.jsx'
import { MAX_INTEGER, skuPayload, validateSku } from '../domain.js'

export default function SkuForm({ products, suppliers, onClose, onSave }) {
  const [values, setValues] = useState({
    productId: products?.[0]?.id != null ? String(products[0].id) : '',
    supplierId: '',
    skuCode: '',
    barcodeValue: '',
    unitLabel: 'box',
    unitsPerPack: '1',
  })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const validation = validateSku(values)
    setErrors(validation)
    if (Object.keys(validation).length) return
    setBusy(true)
    setError('')
    try {
      await onSave(skuPayload(values))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Dialog
      title="Add Product SKU"
      eyebrow="Catalog / New SKU mapping"
      onClose={onClose}
      busy={busy}
    >
      <p className="dialog-description">
        Map a supplier or warehouse SKU code to an existing inventory product.
      </p>
      <form onSubmit={submit} noValidate>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="sku-productId">Product</label>
            <select
              id="sku-productId"
              value={values.productId}
              disabled={busy}
              onChange={(e) => {
                setValues((c) => ({ ...c, productId: e.target.value }))
                setErrors((c) => ({ ...c, productId: '' }))
              }}
            >
              <option value="">Select a product…</option>
              {(products || []).map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.id} · {p.name}
                </option>
              ))}
            </select>
            {errors.productId && (
              <span className="field-error" role="alert">
                {errors.productId}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="sku-supplierId">Supplier (optional)</label>
            <select
              id="sku-supplierId"
              value={values.supplierId}
              disabled={busy}
              onChange={(e) =>
                setValues((c) => ({ ...c, supplierId: e.target.value }))
              }
            >
              <option value="">Any / Warehouse SKU</option>
              {(suppliers || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="sku-skuCode">SKU Code</label>
            <input
              id="sku-skuCode"
              type="text"
              placeholder="e.g. APEX-BOLT-10"
              value={values.skuCode}
              disabled={busy}
              data-initial-focus
              onChange={(e) => {
                setValues((c) => ({ ...c, skuCode: e.target.value }))
                setErrors((c) => ({ ...c, skuCode: '' }))
              }}
            />
            {errors.skuCode && (
              <span className="field-error" role="alert">
                {errors.skuCode}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="sku-barcodeValue">Barcode (optional)</label>
            <input
              id="sku-barcodeValue"
              type="text"
              placeholder="e.g. 123456789012"
              value={values.barcodeValue}
              disabled={busy}
              onChange={(e) =>
                setValues((c) => ({ ...c, barcodeValue: e.target.value }))
              }
            />
          </div>

          <div className="field">
            <label htmlFor="sku-unitLabel">Unit Label</label>
            <input
              id="sku-unitLabel"
              type="text"
              placeholder="e.g. box, case, unit"
              value={values.unitLabel}
              disabled={busy}
              onChange={(e) =>
                setValues((c) => ({ ...c, unitLabel: e.target.value }))
              }
            />
          </div>

          <div className="field">
            <label htmlFor="sku-unitsPerPack">Units per Pack</label>
            <input
              id="sku-unitsPerPack"
              type="number"
              min={1}
              max={MAX_INTEGER}
              value={values.unitsPerPack}
              disabled={busy}
              onChange={(e) => {
                setValues((c) => ({ ...c, unitsPerPack: e.target.value }))
                setErrors((c) => ({ ...c, unitsPerPack: '' }))
              }}
            />
            {errors.unitsPerPack && (
              <span className="field-error" role="alert">
                {errors.unitsPerPack}
              </span>
            )}
          </div>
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
            {busy ? 'Saving…' : 'Add SKU'}
            {!busy && <ArrowRight size={15} />}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

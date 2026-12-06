import { useState } from 'react'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import Dialog from './Dialog.jsx'
import { MAX_INTEGER, supplierPayload, validateSupplier } from '../domain.js'

const fields = [
  ['name', 'Supplier Name', 'text', 'e.g. Apex Fasteners', true],
  ['contactName', 'Contact Name', 'text', 'e.g. Sara Khan', false],
  ['email', 'Email', 'email', 'e.g. sara@apex.example', false],
  ['phone', 'Phone', 'text', 'e.g. +1 555-0100', false],
  ['leadTimeDays', 'Lead Time (days)', 'number', '0', false],
]

export default function SupplierForm({ supplier, onClose, onSave }) {
  const editing = Boolean(supplier)
  const [values, setValues] = useState(
    supplier || {
      name: '',
      contactName: '',
      email: '',
      phone: '',
      leadTimeDays: '0',
    },
  )
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const validation = validateSupplier(values)
    setErrors(validation)
    if (Object.keys(validation).length) {
      document.getElementById(`supplier-field-${Object.keys(validation)[0]}`)?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      await onSave(supplierPayload(values), editing)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Dialog
      title={editing ? 'Edit Supplier' : 'Add Supplier'}
      eyebrow={
        editing ? `Suppliers / #${supplier.id}` : 'Suppliers / New vendor'
      }
      onClose={onClose}
      busy={busy}
    >
      <p className="dialog-description">
        {editing
          ? 'Update supplier contact details and expected lead time.'
          : 'Supplier name is required and must be unique.'}
      </p>
      <form onSubmit={submit} noValidate>
        <div className="form-grid">
          {fields.map(([key, label, type, placeholder, required]) => (
            <div className={`field field-${key}`} key={key}>
              <label htmlFor={`supplier-field-${key}`}>{label}</label>
              <input
                id={`supplier-field-${key}`}
                type={type}
                required={required}
                min={type === 'number' ? 0 : undefined}
                max={type === 'number' ? MAX_INTEGER : undefined}
                placeholder={placeholder}
                value={values[key] ?? ''}
                disabled={busy}
                aria-invalid={Boolean(errors[key])}
                aria-describedby={
                  errors[key] ? `supplier-error-${key}` : undefined
                }
                data-initial-focus={key === 'name' ? true : undefined}
                onChange={(event) => {
                  setValues((current) => ({
                    ...current,
                    [key]: event.target.value,
                  }))
                  setErrors((current) => ({ ...current, [key]: '' }))
                }}
              />
              {errors[key] && (
                <span
                  id={`supplier-error-${key}`}
                  className="field-error"
                  role="alert"
                >
                  {errors[key]}
                </span>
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
            {busy ? 'Saving…' : editing ? 'Save Supplier' : 'Add Supplier'}
            {!busy && <ArrowRight size={15} />}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

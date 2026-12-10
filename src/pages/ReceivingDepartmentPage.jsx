import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, LoaderCircle, PackageCheck, Search } from 'lucide-react'
import { m } from 'motion/react'
import { MAX_INTEGER, number, validateReceiveQty } from '../domain.js'
import { ApiError } from '../api.js'
import { rise } from '../motion.js'
import Dialog from '../components/Dialog.jsx'
import PageHeader from '../components/PageHeader.jsx'

export default function ReceivingDepartmentPage({
  api,
  onNotice,
  pendingReceives = {},
  onPendingReceivesChange,
  initialCartonUid = null,
  onConsumeInitialCarton,
}) {
  const [cartons, setCartons] = useState(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [receivedQty, setReceivedQty] = useState('')
  const [notes, setNotes] = useState('')
  const [requestId, setRequestId] = useState('')
  const [confirmingReconcile, setConfirmingReconcile] = useState(false)
  const [reconcileBusy, setReconcileBusy] = useState(false)
  const [reconcileError, setReconcileError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const requestRef = useRef(null)

  const loadQueue = useCallback(async () => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    setError('')
    try {
      const list = await api.receiving.queue(controller.signal)
      if (!controller.signal.aborted) {
        setCartons(list)
        return list
      }
      return null
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message)
      return null
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadQueue()
    return () => requestRef.current?.abort()
  }, [loadQueue])

  const filtered = useMemo(() => {
    if (!cartons) return []
    const needle = query.trim().toLowerCase()
    if (!needle) return cartons
    return cartons.filter(
      (c) =>
        c.cartonUid.toLowerCase().includes(needle) ||
        c.shipmentReference.toLowerCase().includes(needle) ||
        c.skuCode.toLowerCase().includes(needle) ||
        c.productName.toLowerCase().includes(needle),
    )
  }, [cartons, query])

  function newRequestId() {
    return (
      globalThis.crypto?.randomUUID?.() ??
      `rcv-${Date.now()}-${Math.random().toString(36).slice(2)}`
    )
  }

  function openReceive(carton) {
    const pending = pendingReceives[carton.cartonUid]
    const remaining = Math.max(1, carton.expectedQty - carton.receivedQty)
    setSelected(carton)
    if (pending) {
      setReceivedQty(pending.receivedQty)
      setNotes(pending.notes)
      setRequestId(pending.requestId)
    } else {
      setReceivedQty(String(remaining))
      setNotes('')
      setRequestId(newRequestId())
    }
    setFormError('')
  }

  useEffect(() => {
    if (!initialCartonUid || cartons === null) return
    const match = cartons.find((c) => c.cartonUid === initialCartonUid)
    onConsumeInitialCarton?.()
    if (match) {
      openReceive(match)
    } else {
      onNotice?.({
        message: `${initialCartonUid} is no longer in the receiving queue.`,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartons, initialCartonUid])

  function clearPending(cartonUid) {
    onPendingReceivesChange?.((current) => {
      if (!current[cartonUid]) return current
      const next = { ...current }
      delete next[cartonUid]
      return next
    })
  }

  async function confirmReconcile() {
    if (!selected) return
    const uid = selected.cartonUid
    setReconcileBusy(true)
    setReconcileError('')
    try {
      const refreshed = await loadQueue()
      if (!refreshed) {
        setReconcileError(
          'Could not refresh receiving queue. Original pending request is preserved — retry once the connection is restored.',
        )
        return
      }
      clearPending(uid)
      setRequestId(newRequestId())
      setFormError('')
      setConfirmingReconcile(false)
      const latest = refreshed.find((c) => c.cartonUid === uid)
      if (latest) {
        setSelected(latest)
        setReceivedQty(
          String(Math.max(1, latest.expectedQty - latest.receivedQty)),
        )
        setNotes('')
      } else {
        setSelected(null)
        onNotice({
          message: `${uid} is no longer in the receiving queue.`,
        })
      }
    } finally {
      setReconcileBusy(false)
    }
  }

  const remainingExpected = selected
    ? Math.max(0, selected.expectedQty - selected.receivedQty)
    : 0

  async function submitReceive(event) {
    event.preventDefault()
    const validation = validateReceiveQty(receivedQty, remainingExpected)
    if (validation) {
      setFormError(validation)
      return
    }
    const pendingEntry = {
      requestId,
      receivedQty: String(receivedQty),
      notes: notes.trim(),
    }
    onPendingReceivesChange?.((current) => ({
      ...current,
      [selected.cartonUid]: pendingEntry,
    }))
    setBusy(true)
    setFormError('')
    try {
      const updated = await api.receiving.receive(selected.cartonUid, {
        receivedQty: Number(pendingEntry.receivedQty),
        notes: pendingEntry.notes,
        requestId: pendingEntry.requestId,
      })
      clearPending(selected.cartonUid)
      setSelected(null)
      onNotice({
        message: `Received ${pendingEntry.receivedQty} unit(s) for ${updated.cartonUid} (status: ${updated.receivingStatus}).`,
      })
      await loadQueue()
    } catch (err) {
      // HTTP 400 from Crow /receive is a definitive pre-write validation rejection.
      // HTTP 409, 5xx, and network/timeout errors retain the pending request.
      if (err instanceof ApiError && err.status === 400) {
        clearPending(selected.cartonUid)
        setRequestId(newRequestId())
      }
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Receiving"
        badge="Receiving Dept · Dock Queue"
        error={error}
      />
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="receiving-heading"
        aria-busy={loading}
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <PackageCheck size={19} />
            </span>
            <div>
              <h2 id="receiving-heading">Inbound Receiving Queue</h2>
              <p className="showing-summary">
                {loading
                  ? 'Loading…'
                  : cartons === null
                    ? '— cartons'
                    : `${number(filtered.length)} ${filtered.length === 1 ? 'carton' : 'cartons'} awaiting check-in`}
              </p>
            </div>
          </div>
          <div className="search-box" style={{ maxWidth: '280px' }}>
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Filter receiving queue by carton UID, shipment, or SKU"
              placeholder="Filter carton UID or shipment…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="department-note">
          <span>
            Receiving logs physical carton arrivals and partial counts without
            increasing available product stock until Verification approves them.
          </span>
        </div>

        {error && cartons !== null && (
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
              onClick={loadQueue}
            >
              Retry
            </button>
          </div>
        )}

        {loading && cartons === null ? (
          <div className="loading-state" role="status">
            <h3>Loading receiving queue</h3>
            <p>Fetching expected and partially received cartons.</p>
          </div>
        ) : error && cartons === null ? (
          <div className="empty-state" role="alert">
            <span className="empty-icon">
              <PackageCheck size={25} strokeWidth={1.6} />
            </span>
            <h3>Could not load receiving queue</h3>
            <p>{error}</p>
            <button
              type="button"
              className="button small primary"
              disabled={loading}
              onClick={loadQueue}
            >
              Retry
            </button>
          </div>
        ) : filtered.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Carton UID</th>
                  <th scope="col">Shipment</th>
                  <th scope="col">Product / SKU</th>
                  <th scope="col" className="numeric">
                    Received / Expected
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <code>{c.cartonUid}</code>
                    </td>
                    <td>
                      <strong>{c.shipmentReference}</strong>
                      <div className="muted">{c.supplierName}</div>
                    </td>
                    <td>
                      <strong>{c.productName}</strong>
                      <div className="muted">{c.skuCode}</div>
                    </td>
                    <td className="numeric">
                      {number(c.receivedQty)} / {number(c.expectedQty)}
                    </td>
                    <td>
                      <span className="capability-tag">
                        {c.receivingStatus}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="button small primary"
                        aria-label={`Receive Carton: ${c.cartonUid}`}
                        onClick={() => openReceive(c)}
                      >
                        {pendingReceives[c.cartonUid] ? 'Resume Receive' : 'Receive'}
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
              <PackageCheck size={25} strokeWidth={1.6} />
            </span>
            <h3>Receiving queue is clear</h3>
            <p>
              All expected shipment cartons have been checked in. Create a new
              shipment to queue inbound cartons.
            </p>
          </div>
        )}
      </m.section>

      {selected && !confirmingReconcile && (
        <Dialog
          title={`Receive ${selected.cartonUid}`}
          eyebrow={`Receiving / ${selected.shipmentReference}`}
          onClose={() => setSelected(null)}
          busy={busy}
        >
          <p className="dialog-description">
            {selected.productName} ({selected.skuCode}) · Already received{' '}
            <strong>{number(selected.receivedQty)}</strong> of{' '}
            <strong>{number(selected.expectedQty)}</strong> expected units.
          </p>
          {pendingReceives[selected.cartonUid] && (
            <p className="department-note" role="status">
              Pending receipt locked (request ID preserved). Retry the original
              request, or reconcile after verifying the dock state.
            </p>
          )}
          <form onSubmit={submitReceive} noValidate>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="receive-qty">Units Received Now</label>
                <input
                  id="receive-qty"
                  type="number"
                  min={1}
                  max={remainingExpected > 0 ? remainingExpected : 1}
                  value={receivedQty}
                  disabled={busy || Boolean(pendingReceives[selected.cartonUid])}
                  data-initial-focus
                  onChange={(e) => {
                    setReceivedQty(e.target.value)
                    setFormError('')
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="receive-notes">Dock Notes (optional)</label>
                <input
                  id="receive-notes"
                  type="text"
                  placeholder="e.g. Partial pallet arrival"
                  value={notes}
                  disabled={busy || Boolean(pendingReceives[selected.cartonUid])}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
            {formError && (
              <p className="inline-error" role="alert">
                {formError}
              </p>
            )}
            <div className="dialog-footer">
              {pendingReceives[selected.cartonUid] && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setReconcileError('')
                    setConfirmingReconcile(true)
                  }}
                  disabled={busy}
                >
                  Reconcile &amp; Reset
                </button>
              )}
              <button
                type="button"
                className="button secondary"
                onClick={() => setSelected(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button type="submit" className="button primary" disabled={busy}>
                {busy && <LoaderCircle size={16} className="spin" />}
                {busy ? 'Recording…' : 'Confirm Receipt'}
                {!busy && <ArrowRight size={15} />}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {selected && confirmingReconcile && (
        <Dialog
          title="Reconcile Pending Receipt"
          eyebrow={`Receiving / ${selected.cartonUid}`}
          onClose={() => {
            setConfirmingReconcile(false)
            setReconcileError('')
          }}
          busy={reconcileBusy}
        >
          <p className="dialog-description">
            The previous receiving request may already have been processed by
            the server, even if the response was not received. Verify the actual
            carton and dock records before resetting this request. Resetting
            allows a new request ID and could otherwise result in duplicate
            receiving.
          </p>
          {reconcileError && (
            <p className="inline-error" role="alert">
              {reconcileError}
            </p>
          )}
          <div className="dialog-footer">
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setConfirmingReconcile(false)
                setReconcileError('')
              }}
              disabled={reconcileBusy}
              data-initial-focus
            >
              Cancel
            </button>
            <button
              type="button"
              className="button danger"
              onClick={confirmReconcile}
              disabled={reconcileBusy}
            >
              {reconcileBusy && <LoaderCircle size={16} className="spin" />}
              {reconcileBusy ? 'Refreshing…' : 'Confirm Reset'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}

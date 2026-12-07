import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, LoaderCircle, ShieldCheck } from 'lucide-react'
import { m } from 'motion/react'
import { MAX_INTEGER, number, validateVerification } from '../domain.js'
import { rise } from '../motion.js'
import Dialog from '../components/Dialog.jsx'
import PageHeader from '../components/PageHeader.jsx'

export default function VerificationDepartmentPage({
  api,
  workspace,
  onNotice,
  initialCartonUid = null,
  onConsumeInitialCarton,
}) {
  const [cartons, setCartons] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [approvedQty, setApprovedQty] = useState('0')
  const [rejectedQty, setRejectedQty] = useState('0')
  const [discrepantQty, setDiscrepantQty] = useState('0')
  const [notes, setNotes] = useState('')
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
      const list = await api.verification.queue(controller.signal)
      if (!controller.signal.aborted) setCartons(list)
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadQueue()
    return () => requestRef.current?.abort()
  }, [loadQueue])

  function openVerify(carton) {
    const unverified =
      carton.receivedQty -
      (carton.approvedQty + carton.rejectedQty + carton.discrepantQty)
    setSelected(carton)
    setApprovedQty(String(Math.max(0, unverified)))
    setRejectedQty('0')
    setDiscrepantQty('0')
    setNotes('')
    setFormError('')
  }

  useEffect(() => {
    if (!initialCartonUid || cartons === null) return
    const match = cartons.find((c) => c.cartonUid === initialCartonUid)
    onConsumeInitialCarton?.()
    if (match) {
      openVerify(match)
    } else {
      onNotice?.({
        message: `${initialCartonUid} is no longer in the verification queue.`,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartons, initialCartonUid])

  async function submitVerify(event) {
    event.preventDefault()
    const unverified =
      selected.receivedQty -
      (selected.approvedQty + selected.rejectedQty + selected.discrepantQty)
    const validation = validateVerification(
      { approvedQty, rejectedQty, discrepantQty },
      unverified,
    )
    const firstErr = Object.values(validation)[0]
    if (firstErr) {
      setFormError(firstErr)
      return
    }

    setBusy(true)
    setFormError('')
    try {
      const approved = Number(approvedQty || 0)
      const updated = await api.verification.verify(selected.cartonUid, {
        approvedQty: approved,
        rejectedQty: Number(rejectedQty || 0),
        discrepantQty: Number(discrepantQty || 0),
        notes: notes.trim(),
      })
      setSelected(null)
      onNotice({
        message:
          approved > 0
            ? `Verified ${updated.cartonUid}: +${approved} approved unit(s) added to available inventory.`
            : `Verified ${updated.cartonUid} (${updated.verificationStatus}): no units added to available inventory.`,
      })
      await Promise.all([
        loadQueue(),
        approved > 0 ? workspace.refreshView() : Promise.resolve(),
      ])
    } catch (err) {
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Verification"
        badge="Verification Dept · QA Inspection"
        error={error}
      />
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="verification-heading"
        aria-busy={loading}
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <ShieldCheck size={19} />
            </span>
            <div>
              <h2 id="verification-heading">Verification Queue</h2>
              <p className="showing-summary">
                {loading
                  ? 'Loading…'
                  : cartons === null
                    ? '— cartons'
                    : `${number(cartons.length)} ${cartons.length === 1 ? 'carton' : 'cartons'} pending inspection`}
              </p>
            </div>
          </div>
        </div>

        <div className="department-note">
          <span>
            Only approved quantities commit to inventory_movements and increase
            available product stock. Rejected and discrepant units remain
            excluded.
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
            <h3>Loading verification queue</h3>
            <p>Fetching received cartons awaiting quality inspection.</p>
          </div>
        ) : error && cartons === null ? (
          <div className="empty-state" role="alert">
            <span className="empty-icon">
              <ShieldCheck size={25} strokeWidth={1.6} />
            </span>
            <h3>Could not load verification queue</h3>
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
        ) : cartons && cartons.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Carton UID</th>
                  <th scope="col">Shipment</th>
                  <th scope="col">Product / SKU</th>
                  <th scope="col" className="numeric">
                    Unverified
                  </th>
                  <th scope="col" className="numeric">
                    Approved / Rejected / Discrepant
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {cartons.map((c) => {
                  const unverified =
                    c.receivedQty -
                    (c.approvedQty + c.rejectedQty + c.discrepantQty)
                  return (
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
                        <strong>{number(unverified)}</strong>
                      </td>
                      <td className="numeric">
                        {number(c.approvedQty)} / {number(c.rejectedQty)} /{' '}
                        {number(c.discrepantQty)}
                      </td>
                      <td>
                        <span className="capability-tag">
                          {c.verificationStatus}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="button small primary"
                          aria-label={`Verify Carton: ${c.cartonUid}`}
                          onClick={() => openVerify(c)}
                        >
                          Verify
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-icon">
              <ShieldCheck size={25} strokeWidth={1.6} />
            </span>
            <h3>No cartons awaiting verification</h3>
            <p>
              Receive inbound cartons in the Receiving department to inspect and
              approve stock here.
            </p>
          </div>
        )}
      </m.section>

      {selected && (
        <Dialog
          title={`Verify ${selected.cartonUid}`}
          eyebrow={`Verification / ${selected.shipmentReference}`}
          onClose={() => setSelected(null)}
          busy={busy}
        >
          <p className="dialog-description">
            {selected.productName} ({selected.skuCode}) · Unverified units
            available:{' '}
            <strong>
              {number(
                selected.receivedQty -
                  (selected.approvedQty +
                    selected.rejectedQty +
                    selected.discrepantQty),
              )}
            </strong>
            .
          </p>
          <form onSubmit={submitVerify} noValidate>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="verify-approved">Approved Qty (adds stock)</label>
                <input
                  id="verify-approved"
                  type="number"
                  min={0}
                  max={MAX_INTEGER}
                  value={approvedQty}
                  disabled={busy}
                  data-initial-focus
                  onChange={(e) => {
                    setApprovedQty(e.target.value)
                    setFormError('')
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="verify-rejected">Rejected Qty (excluded)</label>
                <input
                  id="verify-rejected"
                  type="number"
                  min={0}
                  max={MAX_INTEGER}
                  value={rejectedQty}
                  disabled={busy}
                  onChange={(e) => {
                    setRejectedQty(e.target.value)
                    setFormError('')
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="verify-discrepant">
                  Discrepant Qty (excluded)
                </label>
                <input
                  id="verify-discrepant"
                  type="number"
                  min={0}
                  max={MAX_INTEGER}
                  value={discrepantQty}
                  disabled={busy}
                  onChange={(e) => {
                    setDiscrepantQty(e.target.value)
                    setFormError('')
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="verify-notes">Inspection Notes</label>
                <input
                  id="verify-notes"
                  type="text"
                  placeholder="e.g. QC passed"
                  value={notes}
                  disabled={busy}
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
                {busy ? 'Committing…' : 'Commit Verification'}
                {!busy && <ArrowRight size={15} />}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  )
}

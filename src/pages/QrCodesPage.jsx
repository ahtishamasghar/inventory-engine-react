import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Printer, QrCode, RefreshCw, Search } from 'lucide-react'
import { m } from 'motion/react'
import { number } from '../domain.js'
import { rise } from '../motion.js'
import PageHeader from '../components/PageHeader.jsx'
import CartonScannerPanel from '../components/CartonScannerPanel.jsx'
import QrCodeGraphic from '../components/QrCodeGraphic.jsx'

function isRenderableCarton(carton) {
  return (
    carton &&
    typeof carton.cartonUid === 'string' &&
    carton.cartonUid.trim().length > 0 &&
    typeof carton.qrCode === 'string' &&
    carton.qrCode.trim().length > 0
  )
}

export default function QrCodesPage({
  api,
  workspaceName = 'StockRoom',
  onOpenReceiving,
  onOpenVerification,
}) {
  const [cartons, setCartons] = useState(null)
  const [query, setQuery] = useState('')
  const [selectedUids, setSelectedUids] = useState(() => new Set())
  const [printState, setPrintState] = useState({ batchId: 0, cartons: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [skippedCount, setSkippedCount] = useState(0)
  const requestRef = useRef(null)
  const printBatchRef = useRef(0)
  const pendingPrintRef = useRef(null)
  const printFrameRef = useRef(0)

  const loadCartons = useCallback(async () => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    setError('')
    try {
      const shipments = await api.shipments.list('', controller.signal)
      const details = await Promise.all(
        shipments.map((s) => api.shipments.get(s.id, controller.signal)),
      )
      if (controller.signal.aborted) return

      const collected = []
      let invalidCount = 0
      for (const detail of details) {
        const list = Array.isArray(detail?.cartons) ? detail.cartons : []
        for (const carton of list) {
          if (isRenderableCarton(carton)) {
            collected.push(carton)
          } else {
            invalidCount += 1
          }
        }
      }
      setCartons(collected)
      setSkippedCount(invalidCount)
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadCartons()
    return () => {
      requestRef.current?.abort()
      pendingPrintRef.current = null
      cancelAnimationFrame(printFrameRef.current)
    }
  }, [loadCartons])

  const filtered = useMemo(() => {
    if (!cartons) return []
    const needle = query.trim().toLowerCase()
    if (!needle) return cartons
    return cartons.filter(
      (c) =>
        c.cartonUid.toLowerCase().includes(needle) ||
        String(c.shipmentReference ?? '').toLowerCase().includes(needle) ||
        String(c.productName ?? '').toLowerCase().includes(needle),
    )
  }, [cartons, query])

  function triggerPrint(targetCartons) {
    if (!targetCartons || targetCartons.length === 0) return
    const nextBatchId = printBatchRef.current + 1
    printBatchRef.current = nextBatchId
    pendingPrintRef.current = {
      batchId: nextBatchId,
      expected: new Set(targetCartons.map((c) => c.cartonUid)),
      settled: new Set(),
    }
    setPrintState({ batchId: nextBatchId, cartons: targetCartons })
  }

  function handlePrintLabelSettled(batchId, cartonUid) {
    const pending = pendingPrintRef.current
    if (!pending || pending.batchId !== batchId) return
    pending.settled.add(cartonUid)
    if (pending.settled.size >= pending.expected.size) {
      pendingPrintRef.current = null
      cancelAnimationFrame(printFrameRef.current)
      printFrameRef.current = requestAnimationFrame(() => {
        window.print()
      })
    }
  }

  function toggleSelection(uid) {
    setSelectedUids((prev) => {
      const next = new Set(prev)
      if (next.has(uid)) {
        next.delete(uid)
      } else {
        next.add(uid)
      }
      return next
    })
  }

  function toggleSelectAllFiltered() {
    const filteredUids = filtered.map((c) => c.cartonUid)
    const allSelected =
      filteredUids.length > 0 && filteredUids.every((uid) => selectedUids.has(uid))
    setSelectedUids((prev) => {
      const next = new Set(prev)
      if (allSelected) {
        filteredUids.forEach((uid) => next.delete(uid))
      } else {
        filteredUids.forEach((uid) => next.add(uid))
      }
      return next
    })
  }

  const selectedFiltered = filtered.filter((c) => selectedUids.has(c.cartonUid))
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((c) => selectedUids.has(c.cartonUid))

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="QR Codes"
          badge="Milestone 6 · Carton Labels"
          error={error}
        />
        <CartonScannerPanel
          api={api}
          onOpenReceiving={onOpenReceiving}
          onOpenVerification={onOpenVerification}
        />
        <m.section
          variants={rise}
          className="inventory-card glass department-card"
          aria-labelledby="qr-codes-heading"
          aria-busy={loading}
        >
          <div className="inventory-heading">
            <div className="inventory-title">
              <span className="section-icon">
                <QrCode size={19} />
              </span>
              <div>
                <h2 id="qr-codes-heading">Permanent Carton QR Labels</h2>
                <p className="showing-summary">
                  {loading
                    ? 'Loading…'
                    : cartons === null
                      ? '— cartons'
                      : `${number(filtered.length)} ${filtered.length === 1 ? 'carton' : 'cartons'} ready for labeling`}
                </p>
              </div>
            </div>
            <div className="qr-toolbar-actions">
              <div className="search-box" style={{ maxWidth: '280px' }}>
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Filter cartons by UID, shipment reference, or product"
                  placeholder="Filter UID, shipment, product…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="button small secondary"
                onClick={loadCartons}
                disabled={loading}
              >
                <RefreshCw size={14} />
                Refresh
              </button>
              <button
                type="button"
                className="button small primary"
                disabled={loading || filtered.length === 0}
                onClick={() =>
                  triggerPrint(
                    selectedFiltered.length > 0 ? selectedFiltered : filtered,
                  )
                }
              >
                <Printer size={15} />
                {selectedFiltered.length > 0
                  ? `Print Selected (${selectedFiltered.length})`
                  : `Print All (${filtered.length})`}
              </button>
            </div>
          </div>

          {skippedCount > 0 && (
            <p className="department-note" role="status">
              Skipped {number(skippedCount)} carton record(s) with missing carton UID or QR payload.
            </p>
          )}

          {loading ? (
            <p className="showing-summary" role="status">
              Loading carton labels…
            </p>
          ) : error && cartons === null ? (
            <div className="empty-state">
              <span className="empty-icon">
                <QrCode size={25} strokeWidth={1.6} />
              </span>
              <h3>Could not load carton QR labels</h3>
              <p>{error}</p>
              <button
                type="button"
                className="button small primary"
                onClick={loadCartons}
              >
                Retry
              </button>
            </div>
          ) : filtered.length > 0 ? (
            <>
              <div className="qr-select-bar">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                  />
                  <span>
                    Select all visible ({number(filtered.length)})
                  </span>
                </label>
              </div>
              <div className="qr-label-grid">
                {filtered.map((c) => {
                  const checked = selectedUids.has(c.cartonUid)
                  return (
                    <article
                      className="capability-item qr-label-card"
                      key={c.cartonUid}
                    >
                      <div className="capability-head">
                        <label className="checkbox-row">
                          <input
                            type="checkbox"
                            checked={checked}
                            aria-label={`Select carton ${c.cartonUid}`}
                            onChange={() => toggleSelection(c.cartonUid)}
                          />
                          <code>{c.cartonUid}</code>
                        </label>
                        <span className="capability-tag">
                          {c.receivingStatus} / {c.verificationStatus}
                        </span>
                      </div>

                      <div className="qr-card-body">
                        <QrCodeGraphic
                          value={c.qrCode}
                          label={`QR code for ${c.cartonUid}`}
                          size={132}
                        />
                        <dl className="qr-meta-list">
                          <div>
                            <dt>Shipment</dt>
                            <dd>{c.shipmentReference || '—'}</dd>
                          </div>
                          <div>
                            <dt>Product</dt>
                            <dd>{c.productName || '—'}</dd>
                          </div>
                          <div>
                            <dt>Expected</dt>
                            <dd>{number(c.expectedQty ?? 0)}</dd>
                          </div>
                          <div>
                            <dt>Received</dt>
                            <dd>{number(c.receivedQty ?? 0)}</dd>
                          </div>
                        </dl>
                      </div>

                      <div className="qr-card-footer">
                        <button
                          type="button"
                          className="button small secondary"
                          aria-label={`Print label for ${c.cartonUid}`}
                          onClick={() => triggerPrint([c])}
                        >
                          <Printer size={14} />
                          Print Label
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <span className="empty-icon">
                <QrCode size={25} strokeWidth={1.6} />
              </span>
              <h3>
                {cartons && cartons.length > 0
                  ? 'No cartons match your filter'
                  : 'No carton QR labels yet'}
              </h3>
              <p>
                {cartons && cartons.length > 0
                  ? 'Try clearing the search query to see all shipment cartons.'
                  : 'Create an inbound shipment to generate permanent carton UIDs and QR labels.'}
              </p>
            </div>
          )}
        </m.section>
      </div>

      {/* Dedicated print-only sheet */}
      <section className="qr-print-sheet" aria-label="Printable carton QR labels">
        {printState.cartons.map((c) => (
          <article
            className="qr-print-label"
            key={`print-${printState.batchId}-${c.cartonUid}`}
          >
            <header className="qr-print-header">
              <strong>{(workspaceName || '').trim() || 'StockRoom'}</strong>
              <span>Carton Label</span>
            </header>
            <div className="qr-print-content">
              <QrCodeGraphic
                value={c.qrCode}
                label={`Printable QR code for ${c.cartonUid}`}
                size={152}
                onSettled={() =>
                  handlePrintLabelSettled(printState.batchId, c.cartonUid)
                }
              />
              <dl className="qr-meta-list">
                <div>
                  <dt>Carton UID</dt>
                  <dd>
                    <code>{c.cartonUid}</code>
                  </dd>
                </div>
                <div>
                  <dt>Shipment</dt>
                  <dd>{c.shipmentReference || '—'}</dd>
                </div>
                <div>
                  <dt>Product</dt>
                  <dd>{c.productName || '—'}</dd>
                </div>
                <div>
                  <dt>Expected Qty</dt>
                  <dd>{number(c.expectedQty ?? 0)}</dd>
                </div>
                <div>
                  <dt>Received Qty</dt>
                  <dd>{number(c.receivedQty ?? 0)}</dd>
                </div>
              </dl>
            </div>
          </article>
        ))}
      </section>
    </>
  )
}

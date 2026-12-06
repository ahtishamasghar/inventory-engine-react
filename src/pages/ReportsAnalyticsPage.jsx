import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  BarChart3,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Factory,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react'
import { m } from 'motion/react'
import {
  formatPercent,
  formatValuation,
  number,
  validateAnalyticsDateRange,
} from '../domain.js'
import { rise } from '../motion.js'
import PageHeader from '../components/PageHeader.jsx'

function HorizontalBars({ rows, labelKey, valueKey, formatValue = number }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(Number(r[valueKey]) || 0)))
  return (
    <div className="analytics-bars" role="list">
      {rows.map((row) => {
        const val = Number(row[valueKey]) || 0
        const pct = Math.min(100, Math.round((Math.abs(val) / max) * 100))
        return (
          <div className="analytics-bar-row" key={row[labelKey]} role="listitem">
            <div className="analytics-bar-head">
              <span>{row[labelKey]}</span>
              <strong>{formatValue(val)}</strong>
            </div>
            <div className="analytics-bar-track" aria-hidden="true">
              <div
                className="analytics-bar-fill"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function SectionState({ loading, error, empty, emptyText, onRetry, children }) {
  if (loading) {
    return (
      <p className="showing-summary" role="status">
        Loading…
      </p>
    )
  }
  if (error) {
    return (
      <div className="inline-error analytics-error-row" role="alert">
        <span>{error}</span>
        {onRetry && (
          <button type="button" className="button small secondary" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    )
  }
  if (empty) {
    return <p className="showing-summary">{emptyText}</p>
  }
  return children
}

export default function ReportsAnalyticsPage({ api }) {
  const [draftFrom, setDraftFrom] = useState('')
  const [draftTo, setDraftTo] = useState('')
  const [appliedRange, setAppliedRange] = useState({ from: '', to: '' })
  const [dateError, setDateError] = useState('')

  const [overviewState, setOverviewState] = useState({
    data: null,
    loading: true,
    error: '',
  })
  const [suppliersState, setSuppliersState] = useState({
    data: null,
    loading: true,
    error: '',
  })
  const [shipmentsState, setShipmentsState] = useState({
    data: null,
    loading: true,
    error: '',
  })
  const [verificationState, setVerificationState] = useState({
    data: null,
    loading: true,
    error: '',
  })
  const [activityState, setActivityState] = useState({
    data: null,
    loading: true,
    error: '',
  })

  const [movementProductId, setMovementProductId] = useState('')
  const [movementType, setMovementType] = useState('')
  const [movementPage, setMovementPage] = useState(1)
  const [movementsState, setMovementsState] = useState({
    data: null,
    loading: true,
    error: '',
  })

  const controllersRef = useRef({})

  const runSection = useCallback(async (key, setter, fetcher) => {
    controllersRef.current[key]?.abort()
    const controller = new AbortController()
    controllersRef.current[key] = controller
    setter((prev) => ({ ...prev, loading: true, error: '' }))
    try {
      const data = await fetcher(controller.signal)
      if (!controller.signal.aborted) {
        setter({ data, loading: false, error: '' })
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setter((prev) => ({ ...prev, loading: false, error: err.message }))
      }
    }
  }, [])

  const loadOverview = useCallback(
    () =>
      runSection('overview', setOverviewState, (signal) =>
        api.analytics.overview({ lowLimit: 10, priceLimit: 10 }, signal),
      ),
    [api, runSection],
  )

  const loadSuppliers = useCallback(
    (range = appliedRange) =>
      runSection('suppliers', setSuppliersState, (signal) =>
        api.analytics.suppliers(range, signal),
      ),
    [api, appliedRange, runSection],
  )

  const loadShipments = useCallback(
    (range = appliedRange) =>
      runSection('shipments', setShipmentsState, (signal) =>
        api.analytics.shipments(range, signal),
      ),
    [api, appliedRange, runSection],
  )

  const loadVerification = useCallback(
    (range = appliedRange) =>
      runSection('verification', setVerificationState, (signal) =>
        api.analytics.verification(range, signal),
      ),
    [api, appliedRange, runSection],
  )

  const loadActivity = useCallback(
    (range = appliedRange) =>
      runSection('activity', setActivityState, (signal) =>
        api.analytics.activity(range, signal),
      ),
    [api, appliedRange, runSection],
  )

  const loadMovements = useCallback(
    (
      range = appliedRange,
      productId = movementProductId,
      type = movementType,
      page = movementPage,
    ) =>
      runSection('movements', setMovementsState, (signal) =>
        api.analytics.movements(
          {
            from: range.from,
            to: range.to,
            productId,
            movementType: type,
            page,
            limit: 10,
          },
          signal,
        ),
      ),
    [api, appliedRange, movementPage, movementProductId, movementType, runSection],
  )

  useEffect(() => {
    loadOverview()
  }, [loadOverview])

  useEffect(() => {
    loadSuppliers(appliedRange)
    loadShipments(appliedRange)
    loadVerification(appliedRange)
    loadActivity(appliedRange)
  }, [appliedRange, loadActivity, loadShipments, loadSuppliers, loadVerification])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMovements(appliedRange, movementProductId, movementType, movementPage)
    }, 150)
    return () => clearTimeout(timer)
  }, [appliedRange, loadMovements, movementPage, movementProductId, movementType])

  useEffect(() => {
    const controllers = controllersRef.current
    return () => {
      Object.values(controllers).forEach((c) => c?.abort())
    }
  }, [])

  function applyDateFilter(event) {
    event.preventDefault()
    const validation = validateAnalyticsDateRange(draftFrom, draftTo)
    if (validation) {
      setDateError(validation)
      return
    }
    setDateError('')
    setMovementPage(1)
    setAppliedRange({ from: draftFrom.trim(), to: draftTo.trim() })
  }

  function clearDateFilter() {
    setDraftFrom('')
    setDraftTo('')
    setDateError('')
    setMovementPage(1)
    setAppliedRange({ from: '', to: '' })
  }

  function refreshAll() {
    loadOverview()
    loadSuppliers(appliedRange)
    loadShipments(appliedRange)
    loadVerification(appliedRange)
    loadActivity(appliedRange)
    loadMovements(appliedRange, movementProductId, movementType, movementPage)
  }

  const overview = overviewState.data
  const currencyLabel = overview?.summary?.currencyLabel ?? ''
  const suppliers = suppliersState.data?.suppliers ?? []
  const shipments = shipmentsState.data
  const movements = movementsState.data
  const movementPagination = movements?.pagination ?? {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  }
  const verification = verificationState.data
  const activity = activityState.data

  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        badge="Milestone 5 · Analytics"
      />

      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="analytics-filter-heading"
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <BarChart3 size={19} />
            </span>
            <div>
              <h2 id="analytics-filter-heading">Period Filter &amp; Semantics</h2>
              <p className="showing-summary">
                Applies to Suppliers, Shipments, Movements, Verification, and Activity.
                Inventory Overview and Pending Verification Units always show the live snapshot.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="button small secondary"
            onClick={refreshAll}
          >
            <RefreshCw size={14} />
            Refresh All
          </button>
        </div>

        <form className="analytics-date-bar" onSubmit={applyDateFilter} noValidate>
          <div className="field">
            <label htmlFor="analytics-from">From</label>
            <input
              id="analytics-from"
              type="date"
              value={draftFrom}
              onChange={(e) => {
                setDraftFrom(e.target.value)
                setDateError('')
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="analytics-to">To</label>
            <input
              id="analytics-to"
              type="date"
              value={draftTo}
              onChange={(e) => {
                setDraftTo(e.target.value)
                setDateError('')
              }}
            />
          </div>
          <div className="analytics-date-actions">
            <button type="submit" className="button small primary">
              Apply Range
            </button>
            <button
              type="button"
              className="button small secondary"
              onClick={clearDateFilter}
            >
              Clear
            </button>
          </div>
        </form>
        {dateError && (
          <p className="inline-error" role="alert">
            {dateError}
          </p>
        )}
      </m.section>

      {/* 1. Inventory Overview */}
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="overview-heading"
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <Boxes size={19} />
            </span>
            <div>
              <h2 id="overview-heading">Inventory Overview</h2>
              <p className="showing-summary">
                Live Snapshot (ignores date filter) · Catalog Retail Valuation is quantity × unit price, not purchase cost or profit.
              </p>
            </div>
          </div>
          <span className="department-pill">Live Snapshot</span>
        </div>

        <SectionState
          loading={overviewState.loading}
          error={overviewState.error}
          empty={!overview || overview.summary.totalProducts === 0}
          emptyText="No products in inventory yet."
          onRetry={loadOverview}
        >
          {overview && (
            <>
              <div className="analytics-kpi-grid">
                <div className="capability-item">
                  <span className="capability-tag">Products</span>
                  <strong className="analytics-kpi-value">
                    {number(overview.summary.totalProducts)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Available Stock</span>
                  <strong className="analytics-kpi-value">
                    {number(overview.summary.totalAvailableStock)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Low Stock</span>
                  <strong className="analytics-kpi-value">
                    {number(overview.summary.lowStockCount)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Out of Stock</span>
                  <strong className="analytics-kpi-value">
                    {number(overview.summary.outOfStockCount)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">
                    Catalog Retail Valuation
                    {currencyLabel ? ` (${currencyLabel})` : ' (Neutral)'}
                  </span>
                  <strong className="analytics-kpi-value">
                    {formatValuation(overview.summary.catalogValuation, currencyLabel)}
                  </strong>
                </div>
              </div>

              <div className="analytics-two-col">
                <div className="capability-item">
                  <div className="capability-head">
                    <h3>Category Retail Valuation</h3>
                    <span className="capability-tag">SQLite</span>
                  </div>
                  <HorizontalBars
                    rows={overview.byCategory}
                    labelKey="category"
                    valueKey="catalogValuation"
                    formatValue={(v) => formatValuation(v, currencyLabel)}
                  />
                </div>
                <div className="capability-item">
                  <div className="capability-head">
                    <h3>Lowest-Stock Products</h3>
                    <span className="capability-tag">MinHeap</span>
                  </div>
                  <div className="table-wrap">
                    <table className="inventory-table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th className="numeric">Qty</th>
                          <th className="numeric">Min</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.lowestStockProducts.map((p) => (
                          <tr key={p.id}>
                            <td>{p.name}</td>
                            <td className="numeric">{number(p.quantity)}</td>
                            <td className="numeric">{number(p.minStock)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="capability-item">
                <div className="capability-head">
                  <h3>Highest Unit-Price Products</h3>
                  <span className="capability-tag">MergeSort · Unit Price</span>
                </div>
                <div className="table-wrap">
                  <table className="inventory-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Product</th>
                        <th>Category</th>
                        <th className="numeric">Unit Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.highestUnitPriceProducts.map((p) => (
                        <tr key={p.id}>
                          <td className="numeric">{p.id}</td>
                          <td>{p.name}</td>
                          <td>{p.category}</td>
                          <td className="numeric">
                            {formatValuation(p.price, currencyLabel)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </SectionState>
      </m.section>

      {/* 2. Supplier Performance */}
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="suppliers-analytics-heading"
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <Factory size={19} />
            </span>
            <div>
              <h2 id="suppliers-analytics-heading">Supplier Performance</h2>
              <p className="showing-summary">
                Filtered by shipment creation date. Metrics show current cumulative carton outcomes for shipments created in the selected period (cancelled shipments excluded from rates).
              </p>
            </div>
          </div>
        </div>

        <SectionState
          loading={suppliersState.loading}
          error={suppliersState.error}
          empty={suppliers.length === 0}
          emptyText="No suppliers recorded yet."
          onRetry={() => loadSuppliers(appliedRange)}
        >
          <div className="table-wrap">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th className="numeric">Shipments</th>
                  <th className="numeric">Cancelled</th>
                  <th className="numeric">Expected</th>
                  <th className="numeric">Received</th>
                  <th className="numeric">Approved</th>
                  <th className="numeric">Rejected</th>
                  <th className="numeric">Discrepant</th>
                  <th className="numeric">Fill Rate</th>
                  <th className="numeric">Approval Rate</th>
                  <th className="numeric">Discrepancy Rate</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.supplierId}>
                    <td>{s.supplierName}</td>
                    <td className="numeric">{number(s.shipmentCount)}</td>
                    <td className="numeric">{number(s.cancelledCount)}</td>
                    <td className="numeric">{number(s.expectedQty)}</td>
                    <td className="numeric">{number(s.receivedQty)}</td>
                    <td className="numeric">{number(s.approvedQty)}</td>
                    <td className="numeric">{number(s.rejectedQty)}</td>
                    <td className="numeric">{number(s.discrepantQty)}</td>
                    <td className="numeric">{formatPercent(s.receivingFillRate)}</td>
                    <td className="numeric">{formatPercent(s.approvalRate)}</td>
                    <td className="numeric">{formatPercent(s.discrepancyRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionState>
      </m.section>

      {/* 3. Shipment Analytics */}
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="shipments-analytics-heading"
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <Truck size={19} />
            </span>
            <div>
              <h2 id="shipments-analytics-heading">Shipment Analytics</h2>
              <p className="showing-summary">
                Filtered by shipment creation date. Cancelled shipments are counted separately and excluded from quantity totals; closed shipments remain in historical totals.
              </p>
            </div>
          </div>
        </div>

        <SectionState
          loading={shipmentsState.loading}
          error={shipmentsState.error}
          empty={!shipments || (shipments.summary.totalShipments === 0 && shipments.summary.cancelledCount === 0)}
          emptyText="No shipments created in this period."
          onRetry={() => loadShipments(appliedRange)}
        >
          {shipments && (
            <>
              <div className="analytics-kpi-grid">
                <div className="capability-item">
                  <span className="capability-tag">Active / Closed</span>
                  <strong className="analytics-kpi-value">
                    {number(shipments.summary.totalShipments)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Cancelled</span>
                  <strong className="analytics-kpi-value">
                    {number(shipments.summary.cancelledCount)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Expected Units</span>
                  <strong className="analytics-kpi-value">
                    {number(shipments.summary.expectedQty)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Received Units</span>
                  <strong className="analytics-kpi-value">
                    {number(shipments.summary.receivedQty)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Approved Units</span>
                  <strong className="analytics-kpi-value">
                    {number(shipments.summary.approvedQty)}
                  </strong>
                </div>
              </div>

              <div className="analytics-two-col">
                <div className="capability-item">
                  <h3>Status Distribution</h3>
                  <HorizontalBars
                    rows={shipments.byStatus}
                    labelKey="status"
                    valueKey="count"
                  />
                </div>
                <div className="capability-item">
                  <h3>Creation Trends</h3>
                  {shipments.trends.length === 0 ? (
                    <p className="showing-summary">No non-cancelled shipment trends in range.</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="inventory-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th className="numeric">Shipments</th>
                            <th className="numeric">Expected</th>
                            <th className="numeric">Received</th>
                          </tr>
                        </thead>
                        <tbody>
                          {shipments.trends.map((t) => (
                            <tr key={t.date}>
                              <td>{t.date}</td>
                              <td className="numeric">{number(t.shipmentCount)}</td>
                              <td className="numeric">{number(t.expectedQty)}</td>
                              <td className="numeric">{number(t.receivedQty)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </SectionState>
      </m.section>

      {/* 4. Inventory Movement Report */}
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="movements-analytics-heading"
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <Boxes size={19} />
            </span>
            <div>
              <h2 id="movements-analytics-heading">Inventory Movement Report</h2>
              <p className="showing-summary">
                Filtered by movement creation date on the immutable stock ledger.
              </p>
            </div>
          </div>
          <div className="activity-filters">
            <input
              type="number"
              min={0}
              aria-label="Filter movements by product ID"
              placeholder="Product ID"
              value={movementProductId}
              onChange={(e) => {
                setMovementPage(1)
                setMovementProductId(e.target.value)
              }}
              style={{ width: '120px' }}
            />
            <select
              aria-label="Filter movements by type"
              value={movementType}
              onChange={(e) => {
                setMovementPage(1)
                setMovementType(e.target.value)
              }}
            >
              <option value="">All movement types</option>
              <option value="verification_receipt">Verification Receipt</option>
              <option value="manual_adjustment">Manual Adjustment</option>
              <option value="initial_seed">Initial Seed</option>
            </select>
          </div>
        </div>

        <SectionState
          loading={movementsState.loading}
          error={movementsState.error}
          empty={!movements || movementPagination.total === 0}
          emptyText="No inventory movements match the selected filters."
          onRetry={() =>
            loadMovements(appliedRange, movementProductId, movementType, movementPage)
          }
        >
          {movements && (
            <>
              <div className="analytics-kpi-grid">
                <div className="capability-item">
                  <span className="capability-tag">Stock Increases</span>
                  <strong className="analytics-kpi-value">
                    +{number(movements.summary.totalIncreases)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Stock Decreases</span>
                  <strong className="analytics-kpi-value">
                    -{number(movements.summary.totalDecreases)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Net Delta</span>
                  <strong className="analytics-kpi-value">
                    {movements.summary.netDelta > 0
                      ? `+${number(movements.summary.netDelta)}`
                      : number(movements.summary.netDelta)}
                  </strong>
                </div>
              </div>

              <div className="table-wrap">
                <table className="inventory-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Product</th>
                      <th>Type</th>
                      <th className="numeric">Delta</th>
                      <th className="numeric">Balance</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.movements.map((mRow) => (
                      <tr key={mRow.id}>
                        <td>{mRow.createdAt}</td>
                        <td>
                          {mRow.productName} (#{mRow.productId})
                        </td>
                        <td>
                          <span className="capability-tag">{mRow.movementType}</span>
                        </td>
                        <td className="numeric">
                          {mRow.quantityDelta > 0
                            ? `+${number(mRow.quantityDelta)}`
                            : number(mRow.quantityDelta)}
                        </td>
                        <td className="numeric">{number(mRow.balanceAfter)}</td>
                        <td>{mRow.reason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pagination-row">
                <span className="showing-summary">
                  Page {movementPagination.page} of {Math.max(1, movementPagination.totalPages)} ({number(movementPagination.total)} total)
                </span>
                <div className="pagination-buttons">
                  <button
                    type="button"
                    className="button small secondary"
                    disabled={movementPagination.page <= 1}
                    onClick={() => setMovementPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={15} />
                    Previous
                  </button>
                  <button
                    type="button"
                    className="button small secondary"
                    disabled={
                      movementPagination.page >= movementPagination.totalPages
                    }
                    onClick={() => setMovementPage((p) => p + 1)}
                  >
                    Next
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </>
          )}
        </SectionState>
      </m.section>

      {/* 5. Verification Analytics */}
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="verification-analytics-heading"
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <ShieldCheck size={19} />
            </span>
            <div>
              <h2 id="verification-analytics-heading">Verification Analytics</h2>
              <p className="showing-summary">
                Pending Verification Units show the current active backlog (ignoring date filter and excluding cancelled/closed shipments). Breakdown and snapshot show cumulative carton totals grouped by latest verified_at update, not daily throughput.
              </p>
            </div>
          </div>
        </div>

        <SectionState
          loading={verificationState.loading}
          error={verificationState.error}
          empty={
            !verification ||
            (verification.byStatus.length === 0 &&
              verification.summary.pendingVerificationUnits === 0)
          }
          emptyText="No carton verification records match the selected period."
          onRetry={() => loadVerification(appliedRange)}
        >
          {verification && (
            <>
              <div className="analytics-kpi-grid">
                <div className="capability-item">
                  <span className="capability-tag">Approved Units</span>
                  <strong className="analytics-kpi-value">
                    {number(verification.summary.approvedQty)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Rejected Units</span>
                  <strong className="analytics-kpi-value">
                    {number(verification.summary.rejectedQty)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">Discrepant Units</span>
                  <strong className="analytics-kpi-value">
                    {number(verification.summary.discrepantQty)}
                  </strong>
                </div>
                <div className="capability-item">
                  <span className="capability-tag">
                    Pending Active Backlog (Live)
                  </span>
                  <strong className="analytics-kpi-value">
                    {number(verification.summary.pendingVerificationUnits)}
                  </strong>
                </div>
              </div>

              <div className="analytics-two-col">
                <div className="capability-item">
                  <h3>Verification Status Breakdown</h3>
                  <div className="table-wrap">
                    <table className="inventory-table">
                      <thead>
                        <tr>
                          <th>Status</th>
                          <th className="numeric">Cartons</th>
                          <th className="numeric">Approved</th>
                          <th className="numeric">Rejected</th>
                          <th className="numeric">Discrepant</th>
                        </tr>
                      </thead>
                      <tbody>
                        {verification.byStatus.map((row) => (
                          <tr key={row.verificationStatus}>
                            <td>{row.verificationStatus}</td>
                            <td className="numeric">{number(row.cartonCount)}</td>
                            <td className="numeric">{number(row.approvedQty)}</td>
                            <td className="numeric">{number(row.rejectedQty)}</td>
                            <td className="numeric">{number(row.discrepantQty)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="capability-item">
                  <h3>Cumulative Snapshot by Latest Update</h3>
                  {verification.snapshotByLatestUpdate.length === 0 ? (
                    <p className="showing-summary">No verified cartons in this range.</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="inventory-table">
                        <thead>
                          <tr>
                            <th>Latest Update</th>
                            <th className="numeric">Cartons</th>
                            <th className="numeric">Approved</th>
                            <th className="numeric">Rejected</th>
                            <th className="numeric">Discrepant</th>
                          </tr>
                        </thead>
                        <tbody>
                          {verification.snapshotByLatestUpdate.map((row) => (
                            <tr key={row.date}>
                              <td>{row.date}</td>
                              <td className="numeric">{number(row.cartonCount)}</td>
                              <td className="numeric">{number(row.approvedQty)}</td>
                              <td className="numeric">{number(row.rejectedQty)}</td>
                              <td className="numeric">{number(row.discrepantQty)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </SectionState>
      </m.section>

      {/* 6. Activity Summary */}
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="activity-analytics-heading"
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <Activity size={19} />
            </span>
            <div>
              <h2 id="activity-analytics-heading">Activity Summary</h2>
              <p className="showing-summary">
                Filtered by activity log creation date. Total events: {activity ? number(activity.totalEvents) : '—'}
              </p>
            </div>
          </div>
        </div>

        <SectionState
          loading={activityState.loading}
          error={activityState.error}
          empty={!activity || activity.totalEvents === 0}
          emptyText="No activity events recorded in this period."
          onRetry={() => loadActivity(appliedRange)}
        >
          {activity && (
            <>
              <div className="analytics-two-col">
                <div className="capability-item">
                  <h3>Events by Department</h3>
                  <HorizontalBars
                    rows={activity.byDepartment}
                    labelKey="department"
                    valueKey="count"
                  />
                </div>
                <div className="capability-item">
                  <h3>Top Actions</h3>
                  <div className="table-wrap">
                    <table className="inventory-table">
                      <thead>
                        <tr>
                          <th>Department</th>
                          <th>Action</th>
                          <th className="numeric">Count</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activity.byAction.map((row) => (
                          <tr key={`${row.department}-${row.action}`}>
                            <td>{row.department}</td>
                            <td>{row.action}</td>
                            <td className="numeric">{number(row.count)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="capability-item">
                <div className="capability-head">
                  <h3>Daily Activity Trends</h3>
                  <span className="capability-tag">activity_logs.created_at</span>
                </div>
                {activity.trends.length === 0 ? (
                  <p className="showing-summary">No activity trends in this range.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="inventory-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Department</th>
                          <th className="numeric">Events</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activity.trends.map((row) => (
                          <tr key={`${row.date}-${row.department}`}>
                            <td>{row.date}</td>
                            <td>{row.department}</td>
                            <td className="numeric">{number(row.count)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </SectionState>
      </m.section>
    </>
  )
}

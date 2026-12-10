import { Plus, Table2 } from 'lucide-react'
import { m } from 'motion/react'
import { number } from '../domain.js'
import { rise } from '../motion.js'
import { viewLabels } from '../hooks/useInventoryWorkspace.js'
import Dashboard from '../components/Dashboard.jsx'
import InventoryToolbar from '../components/InventoryToolbar.jsx'
import PageHeader from '../components/PageHeader.jsx'
import ProductTable from '../components/ProductTable.jsx'
import StockInsights from '../components/StockInsights.jsx'

export default function InventoryWorkspacePage({
  section,
  workspace,
  onOpenLowStock,
  onOpenLowestStock,
}) {
  const {
    all,
    rows,
    view,
    stats,
    loading,
    error,
    search,
    searchMode,
    activeSearch,
    searchError,
    updated,
    queueSearch,
    submitSearch,
    showAll,
    selectView,
    openEditor,
    openNewEditor,
    confirmDelete,
  } = workspace

  const title =
    section === 'low'
      ? 'Stock watch'
      : section === 'inventory'
        ? 'Inventory'
        : 'Dashboard'

  return (
    <>
      <PageHeader title={title} updated={updated} error={error} />
      {section === 'dashboard' ? (
        <>
          <Dashboard
            stats={stats}
            loading={loading}
            stale={Boolean(error)}
            onLowStock={onOpenLowStock}
          />
          <StockInsights
            stats={stats}
            loading={loading}
            onLowest={
              onOpenLowestStock || (() => selectView('lowest'))
            }
          />
        </>
      ) : (
        <m.section
          variants={rise}
          className="inventory-card glass"
          aria-labelledby="inventory-heading"
          aria-busy={loading}
        >
          <div className="inventory-heading">
            <div className="inventory-title">
              <span className="section-icon">
                <Table2 size={19} />
              </span>
              <div>
                <h2 id="inventory-heading">Currently Showing</h2>
                <p className="showing-summary" data-testid="showing-count">
                  {loading
                    ? 'Updating…'
                    : all === null
                      ? '— items'
                      : `${number(rows.length)} ${rows.length === 1 ? 'item' : 'items'}`}
                </p>
              </div>
            </div>
            <button
              className="button primary add-product"
              onClick={openNewEditor}
            >
              <Plus size={17} />
              Add Product
            </button>
          </div>
          <InventoryToolbar
            view={view}
            loading={loading}
            search={search}
            searchMode={searchMode}
            searchError={searchError}
            onSearchChange={queueSearch}
            onSubmit={submitSearch}
            onView={selectView}
          />
          <ProductTable
            products={rows}
            loading={loading}
            loaded={all !== null}
            failed={!!error}
            onEdit={openEditor}
            onDelete={confirmDelete}
            query={activeSearch}
            onAdd={openNewEditor}
            onReset={showAll}
            view={view}
          />
          <div className="table-footer">
            <span role="status" aria-live="polite" aria-atomic="true">
              {loading ? (
                'Updating inventory…'
              ) : all === null ? (
                'Waiting for inventory data'
              ) : (
                <>
                  {error ? 'Last successful view: ' : ''}
                  {view === 'all' ? (
                    `Showing ${number(rows.length)} of ${number(all.length)} products`
                  ) : (
                    <>
                      {viewLabels[view]}
                      {view === 'search' ? ` · #${activeSearch}` : ''}
                      {view === 'name' ? ` · “${activeSearch}”` : ''}
                      {` · ${number(rows.length)} ${rows.length === 1 ? 'result' : 'results'}`}
                    </>
                  )}
                </>
              )}
            </span>
            {error && all !== null && <span>Last successful snapshot</span>}
          </div>
        </m.section>
      )}
    </>
  )
}

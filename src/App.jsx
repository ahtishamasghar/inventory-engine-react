import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import {
  ArrowUpRight,
  Check,
  CircleCheck,
  Clock3,
  LoaderCircle,
  Plus,
  Table2,
  TriangleAlert,
  WifiOff,
  X,
} from 'lucide-react'
import { createApi, resolveBase } from './api.js'
import { isLow, MAX_INTEGER, number, summarize } from './domain.js'
import { page, rise, useMotionTiming } from './motion.js'
import Dashboard from './components/Dashboard.jsx'
import ProductTable from './components/ProductTable.jsx'
import ProductForm from './components/ProductForm.jsx'
import Dialog from './components/Dialog.jsx'
import Documentation from './components/Documentation.jsx'
import ProjectDetails from './components/ProjectDetails.jsx'
import Navigation from './components/Navigation.jsx'
import WorkspaceBar from './components/WorkspaceBar.jsx'
import InventoryToolbar from './components/InventoryToolbar.jsx'
import StockInsights from './components/StockInsights.jsx'

const base = resolveBase(import.meta.env.VITE_API_BASE_URL, import.meta.env.DEV)
const api = createApi(base)
const viewLabels = {
  all: 'All products',
  id: 'Sorted by ID',
  price: 'Sorted by price',
  lowest: 'Lowest stock',
  search: 'Search results',
  name: 'Name search results',
  low: 'Low stock products',
}

export default function App() {
  const [all, setAll] = useState(null)
  const [rows, setRows] = useState([])
  const [view, setView] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [searchMode, setSearchMode] = useState('id')
  const [activeSearch, setActiveSearch] = useState('')
  const [searchError, setSearchError] = useState('')
  const [updated, setUpdated] = useState(null)
  const [editor, setEditor] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [notice, setNotice] = useState(null)
  const [help, setHelp] = useState(false)
  const [documentation, setDocumentation] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const closeMobile = useCallback(() => setMobileOpen(false), [])
  const timing = useMotionTiming()
  const openEditor = useCallback((product) => setEditor({ product }), [])
  const confirmDelete = useCallback((product) => {
    setDeleting(product)
    setDeleteError('')
  }, [])
  const requestRef = useRef(null)
  const searchTimer = useRef(null)
  // Keep request intent separate from the last successful snapshot shown below.
  const requestedView = useRef({ view: 'all', query: '' })

  const load = useCallback(async (nextView = 'all', id = '') => {
    requestedView.current = { view: nextView, query: id }
    clearTimeout(searchTimer.current)
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    setError('')
    setSearchError('')
    try {
      const products = await api.all(controller.signal)
      let result = products
      if (nextView === 'id' || nextView === 'price')
        result = await api.sorted(nextView, controller.signal)
      if (nextView === 'low') result = products.filter(isLow)
      if (nextView === 'name')
        result = await api.searchByName(id, controller.signal)
      if (nextView === 'lowest' || nextView === 'search') {
        try {
          result = [
            await (nextView === 'lowest'
              ? api.lowest(controller.signal)
              : api.search(id, controller.signal)),
          ]
        } catch (err) {
          if (err.status === 404) result = []
          else throw err
        }
      }
      if (controller.signal.aborted) return
      setAll(products)
      setRows(result)
      setView(nextView)
      if (nextView === 'search' || nextView === 'name') setActiveSearch(id)
      setUpdated(new Date())
    } catch (err) {
      if (!controller.signal.aborted)
        setError(
          `Couldn’t load ${viewLabels[nextView].toLowerCase()}${id !== '' ? ` for “${id}”` : ''}. ${err.message}`,
        )
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    return () => {
      requestRef.current?.abort()
      clearTimeout(searchTimer.current)
    }
  }, [load])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])
  const stats = useMemo(() => (all === null ? null : summarize(all)), [all])

  async function save(product, editing) {
    await api.save(product, editing)
    setEditor(null)
    setNotice({
      message: `${product.name} ${editing ? 'updated' : 'added'} successfully.`,
    })
    await refreshView()
  }
  async function remove() {
    setDeleteBusy(true)
    setDeleteError('')
    try {
      await api.remove(deleting.id)
      setNotice({ message: `${deleting.name} deleted successfully.` })
      setDeleting(null)
      await refreshView()
    } catch (err) {
      setDeleteError(err.message)
    } finally {
      setDeleteBusy(false)
    }
  }
  function runSearch(value, mode) {
    if (!value.trim()) return load('all')
    if (
      mode === 'id' &&
      (!/^\d+$/.test(value.trim()) || Number(value) > MAX_INTEGER)
    ) {
      requestRef.current?.abort()
      setSearchError(
        `Enter a product ID from 0 to ${MAX_INTEGER.toLocaleString('en')}.`,
      )
      setLoading(false)
      return
    }
    load(
      mode === 'name' ? 'name' : 'search',
      mode === 'name' ? value.trim() : Number(value),
    )
  }
  function queueSearch(value, mode = searchMode) {
    setSearch(value)
    setSearchMode(mode)
    setSearchError('')
    clearTimeout(searchTimer.current)
    requestRef.current?.abort()
    setLoading(true)
    // Cancel superseded reads immediately; wait briefly before issuing the next query.
    searchTimer.current = setTimeout(() => runSearch(value, mode), 350)
  }
  function submitSearch(e) {
    e.preventDefault()
    clearTimeout(searchTimer.current)
    runSearch(search, searchMode)
  }
  function showAll() {
    setSearchMode('id')
    selectView('all')
  }
  function selectView(nextView) {
    setSearch('')
    return load(nextView)
  }
  function refreshView() {
    const { view: nextView, query } = requestedView.current
    return load(nextView, query)
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to inventory
      </a>
      <Navigation
        view={view}
        lowCount={stats?.low}
        mobileOpen={mobileOpen}
        onCloseMobile={closeMobile}
        onNavigate={(target) =>
          target === 'all' ? showAll() : selectView(target)
        }
      />
      <m.div
        className="main-shell"
        initial={timing.reduced ? false : 'hidden'}
        animate="visible"
        variants={page}
      >
        <WorkspaceBar
          view={view}
          configured={!!base}
          loading={loading}
          error={!!error}
          mobileOpen={mobileOpen}
          onMenu={() => setMobileOpen(true)}
        />
        <m.header className="project-header" variants={rise}>
          <ProjectDetails onDocumentation={() => setDocumentation(true)} />
        </m.header>
        <main id="main" tabIndex={-1}>
          {error && (
            <div className="connection-alert glass" role="alert">
              <WifiOff size={21} />
              <div>
                <strong>
                  {base
                    ? 'We couldn’t refresh your inventory'
                    : 'Inventory API not connected'}
                </strong>
                <p>
                  {base ? error : 'Connect the API to load your inventory.'}
                  {all !== null
                    ? ' Displaying the last successful snapshot; values may be outdated.'
                    : ''}
                </p>
              </div>
              <button
                className="button small secondary"
                onClick={() => (base ? refreshView() : setHelp(true))}
                disabled={loading}
              >
                {base ? 'Retry connection' : 'Setup details'}
                <ArrowUpRight size={15} />
              </button>
            </div>
          )}
          <m.div className="page-heading" variants={rise}>
            <h1>Dashboard</h1>
            {updated && (
              <span className="sync-time">
                <Clock3 size={14} />
                {error ? 'Last successful sync' : 'Last synced'}{' '}
                <time dateTime={updated.toISOString()}>
                  {updated.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </time>
              </span>
            )}
          </m.div>
          <Dashboard
            stats={stats}
            loading={loading}
            stale={Boolean(error)}
            onLowStock={() => selectView('low')}
          />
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
                onClick={() => setEditor({})}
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
              onAdd={() => setEditor({})}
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
          <StockInsights
            stats={stats}
            loading={loading}
            onLowest={() => selectView('lowest')}
          />
        </main>
      </m.div>
      <AnimatePresence>
        {notice && (
          <m.div
            key="inventory-notification"
            className="glass toast"
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={timing.toast}
          >
            <CircleCheck size={19} />
            <span>{notice.message}</span>
            <button
              className="icon-button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
            >
              <X size={16} />
            </button>
          </m.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {editor && (
          <ProductForm
            key="product-editor"
            product={editor.product}
            onClose={() => setEditor(null)}
            onSave={save}
          />
        )}
        {deleting && (
          <Dialog
            key="delete"
            title="Delete Product"
            eyebrow="Inventory / Remove product"
            onClose={() => setDeleting(null)}
            busy={deleteBusy}
            className="delete-dialog"
          >
            <div className="delete-icon">
              <TriangleAlert size={26} />
            </div>
            <p className="dialog-description">
              Delete <strong>{deleting.name}</strong> (#{deleting.id}) from your
              inventory? This permanently removes the product and its stock
              record.
            </p>
            {deleteError && (
              <p className="inline-error" role="alert">
                {deleteError}
              </p>
            )}
            <div className="dialog-footer">
              <button
                className="button secondary"
                onClick={() => setDeleting(null)}
                data-initial-focus
                disabled={deleteBusy}
              >
                Cancel
              </button>
              <button
                className="button danger"
                onClick={remove}
                disabled={deleteBusy}
              >
                {deleteBusy && <LoaderCircle size={16} className="spin" />}
                {deleteBusy ? 'Deleting…' : 'Delete Product'}
              </button>
            </div>
          </Dialog>
        )}
        {help && (
          <Dialog
            key="connection-guide"
            title="Your workspace, connected"
            eyebrow="StockRoom / Connection guide"
            onClose={() => setHelp(false)}
          >
            <div className="help-content">
              <p>
                StockRoom reads and saves products directly through your
                Inventory Optimization Engine. No sample inventory is used.
              </p>
              <div className="connection-detail">
                <span>API base URL</span>
                <code>{base || 'Not configured'}</code>
              </div>
              <h3>Local development</h3>
              <p>
                Start the Crow server on port 8080, then run{' '}
                <code>npm run dev</code>. Vite forwards local API requests to
                the server.
              </p>
              <h3>Public website</h3>
              <p>
                Set the GitHub repository variable{' '}
                <code>VITE_API_BASE_URL</code> to your public HTTPS backend URL,
                including <code>/api</code>, then rerun the deployment. The
                backend must allow this website’s origin through CORS.
              </p>
              <h3>Reading your stock</h3>
              <p>
                Low stock means quantity is at or below minimum stock. Dashboard
                totals always reflect the full inventory, even when viewing
                search or sorted results. Prices use your inventory’s currency;
                the API does not specify one.
              </p>
            </div>
            <div className="dialog-footer">
              <button className="button primary" onClick={() => setHelp(false)}>
                Got it
                <Check size={16} />
              </button>
            </div>
          </Dialog>
        )}
        {documentation && (
          <Documentation
            key="documentation"
            onClose={() => setDocumentation(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

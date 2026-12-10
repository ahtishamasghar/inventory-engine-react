import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import {
  ArrowUpRight,
  Check,
  CircleCheck,
  LoaderCircle,
  TriangleAlert,
  WifiOff,
  X,
} from 'lucide-react'
import { createApi, resolveBase } from './api.js'
import { useInventoryWorkspace } from './hooks/useInventoryWorkspace.js'
import { page, rise, useMotionTiming } from './motion.js'
import { getHashForSection, parseSectionFromHash } from './navigation.js'
import Dialog from './components/Dialog.jsx'
import Documentation from './components/Documentation.jsx'
import Navigation from './components/Navigation.jsx'
import ProductForm from './components/ProductForm.jsx'
import ProjectDetails from './components/ProjectDetails.jsx'
import WorkspaceBar from './components/WorkspaceBar.jsx'
import ActivityHistoryPage from './pages/ActivityHistoryPage.jsx'
import InventoryWorkspacePage from './pages/InventoryWorkspacePage.jsx'
import ProductsSuppliersPage from './pages/ProductsSuppliersPage.jsx'
import QrCodesPage from './pages/QrCodesPage.jsx'
import ReceivingDepartmentPage from './pages/ReceivingDepartmentPage.jsx'
import ReportsAnalyticsPage from './pages/ReportsAnalyticsPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import ShipmentsPage from './pages/ShipmentsPage.jsx'
import VerificationDepartmentPage from './pages/VerificationDepartmentPage.jsx'

const base = resolveBase(import.meta.env.VITE_API_BASE_URL, import.meta.env.DEV)
const api = createApi(base)
const INVENTORY_SECTIONS = new Set(['dashboard', 'low', 'inventory'])
const DEFAULT_SETTINGS = {
  workspaceName: 'StockRoom',
  currencyLabel: '',
  defaultMinStock: 5,
  lowStockAlertsEnabled: true,
}

export default function App() {
  const [section, setSection] = useState(() =>
    parseSectionFromHash(window.location.hash),
  )
  const sectionRef = useRef(section)
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [settingsLoading, setSettingsLoading] = useState(Boolean(base))
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [settingsError, setSettingsError] = useState('')
  const settingsRequestRef = useRef(null)
  const settingsEpochRef = useRef(0)
  const [pendingReceives, setPendingReceives] = useState({})
  const [handoffCarton, setHandoffCarton] = useState(null)
  const [notice, setNotice] = useState(null)
  const [help, setHelp] = useState(false)
  const [documentation, setDocumentation] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const closeMobile = useCallback(() => setMobileOpen(false), [])
  const timing = useMotionTiming()

  const workspace = useInventoryWorkspace(api, setNotice)
  const {
    all,
    stats,
    loading,
    error,
    updated,
    editor,
    deleting,
    deleteBusy,
    deleteError,
    save,
    remove,
    showAll,
    selectView,
    refreshView,
    closeEditor,
    closeDelete,
    view,
  } = workspace

  const syncSectionView = useCallback(
    (nextSection, currentView) => {
      if (nextSection === 'low' && currentView !== 'low') {
        selectView('low')
      } else if (
        (nextSection === 'dashboard' || nextSection === 'inventory') &&
        currentView === 'low'
      ) {
        showAll()
      }
    },
    [selectView, showAll],
  )

  useEffect(() => {
    const initialSection = parseSectionFromHash(window.location.hash)
    if (initialSection === 'low') {
      selectView('low')
    }
  }, [selectView])

  const loadSettings = useCallback(async () => {
    if (!base) return
    settingsRequestRef.current?.abort()
    const controller = new AbortController()
    settingsRequestRef.current = controller
    const epoch = ++settingsEpochRef.current
    setSettingsLoading(true)
    setSettingsError('')
    try {
      const loaded = await api.settings.get(controller.signal)
      if (!controller.signal.aborted && settingsEpochRef.current === epoch) {
        setSettings(loaded)
        setSettingsLoaded(true)
      }
    } catch (err) {
      if (!controller.signal.aborted && settingsEpochRef.current === epoch) {
        setSettingsError(err.message || 'Could not load workspace settings.')
      }
    } finally {
      if (!controller.signal.aborted && settingsEpochRef.current === epoch) {
        setSettingsLoading(false)
      }
    }
  }, [])

  const handleSettingsSaved = useCallback((persisted) => {
    settingsEpochRef.current += 1
    settingsRequestRef.current?.abort()
    setSettings(persisted)
    setSettingsLoaded(true)
    setSettingsError('')
    setSettingsLoading(false)
  }, [])

  useEffect(() => {
    loadSettings()
    return () => settingsRequestRef.current?.abort()
  }, [loadSettings])

  useEffect(() => {
    function handleHashChange() {
      const next = parseSectionFromHash(window.location.hash)
      if (next === sectionRef.current) return
      sectionRef.current = next
      setSection(next)
      setHandoffCarton((current) =>
        current && current.department !== next ? null : current,
      )
      syncSectionView(next, view)
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [syncSectionView, view])

  const navigateTo = useCallback(
    (nextSection) => {
      sectionRef.current = nextSection
      const targetHash = getHashForSection(nextSection)
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash
      }
      setSection(nextSection)
      setHandoffCarton((current) =>
        current && current.department !== nextSection ? null : current,
      )
      if (nextSection === 'low') {
        selectView('low')
      } else if (nextSection === 'dashboard' || nextSection === 'inventory') {
        showAll()
      }
    },
    [selectView, showAll],
  )

  const openLowestStock = useCallback(() => {
    sectionRef.current = 'inventory'
    const targetHash = getHashForSection('inventory')
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash
    }
    setSection('inventory')
    setHandoffCarton(null)
    selectView('lowest')
  }, [selectView])

  const openCartonInDepartment = useCallback(
    (department, cartonUid) => {
      setHandoffCarton({ department, cartonUid })
      navigateTo(department)
    },
    [navigateTo],
  )

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to inventory
      </a>
      <Navigation
        section={section}
        workspaceName={settings.workspaceName}
        lowCount={settings.lowStockAlertsEnabled ? stats?.low : null}
        mobileOpen={mobileOpen}
        onCloseMobile={closeMobile}
        onNavigate={navigateTo}
      />
      <m.div
        className="main-shell"
        initial={timing.reduced ? false : 'hidden'}
        animate="visible"
        variants={page}
      >
        <WorkspaceBar
          section={section}
          workspaceName={settings.workspaceName}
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
          {INVENTORY_SECTIONS.has(section) ? (
            <InventoryWorkspacePage
              section={section}
              workspace={workspace}
              onOpenLowStock={() => navigateTo('low')}
              onOpenLowestStock={openLowestStock}
            />
          ) : section === 'catalog' ? (
            <ProductsSuppliersPage
              api={api}
              workspace={workspace}
              onNotice={setNotice}
            />
          ) : section === 'shipments' ? (
            <ShipmentsPage
              api={api}
              workspace={workspace}
              onNotice={setNotice}
            />
          ) : section === 'receiving' ? (
            <ReceivingDepartmentPage
              api={api}
              onNotice={setNotice}
              pendingReceives={pendingReceives}
              onPendingReceivesChange={setPendingReceives}
              initialCartonUid={
                handoffCarton?.department === 'receiving'
                  ? handoffCarton.cartonUid
                  : null
              }
              onConsumeInitialCarton={() => setHandoffCarton(null)}
            />
          ) : section === 'verification' ? (
            <VerificationDepartmentPage
              api={api}
              workspace={workspace}
              onNotice={setNotice}
              initialCartonUid={
                handoffCarton?.department === 'verification'
                  ? handoffCarton.cartonUid
                  : null
              }
              onConsumeInitialCarton={() => setHandoffCarton(null)}
            />
          ) : section === 'settings' ? (
            <SettingsPage
              api={api}
              settings={settings}
              loading={settingsLoading}
              loaded={settingsLoaded}
              loadError={settingsError}
              onRetry={loadSettings}
              onNotice={setNotice}
              onSettingsSaved={handleSettingsSaved}
            />
          ) : section === 'activity' ? (
            <ActivityHistoryPage api={api} />
          ) : section === 'reports' ? (
            <ReportsAnalyticsPage api={api} />
          ) : section === 'qr' ? (
            <QrCodesPage
              api={api}
              workspaceName={settings.workspaceName}
              onOpenReceiving={(uid) => openCartonInDepartment('receiving', uid)}
              onOpenVerification={(uid) =>
                openCartonInDepartment('verification', uid)
              }
            />
          ) : (
            <InventoryWorkspacePage
              section="dashboard"
              workspace={workspace}
              onOpenLowStock={() => navigateTo('low')}
              onOpenLowestStock={openLowestStock}
            />
          )}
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
            defaultMinStock={settings.defaultMinStock}
            onClose={closeEditor}
            onSave={save}
          />
        )}
        {deleting && (
          <Dialog
            key="delete"
            title="Delete Product"
            eyebrow="Inventory / Remove product"
            onClose={closeDelete}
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
                onClick={closeDelete}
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

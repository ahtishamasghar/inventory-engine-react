import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Factory,
  Layers3,
  LoaderCircle,
  Package,
  Pencil,
  Plus,
  Table2,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { m } from 'motion/react'
import { number } from '../domain.js'
import { viewLabels } from '../hooks/useInventoryWorkspace.js'
import { rise } from '../motion.js'
import AnimatedNumber from '../components/AnimatedNumber.jsx'
import Dialog from '../components/Dialog.jsx'
import InventoryToolbar from '../components/InventoryToolbar.jsx'
import PageHeader from '../components/PageHeader.jsx'
import ProductTable from '../components/ProductTable.jsx'
import SkuForm from '../components/SkuForm.jsx'
import SupplierForm from '../components/SupplierForm.jsx'

export default function ProductsSuppliersPage({ api, workspace, onNotice }) {
  const [tab, setTab] = useState('suppliers')
  const [suppliers, setSuppliers] = useState(null)
  const [loadingSuppliers, setLoadingSuppliers] = useState(true)
  const [supplierError, setSupplierError] = useState('')
  const [supplierEditor, setSupplierEditor] = useState(null)
  const [deletingSupplier, setDeletingSupplier] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [skus, setSkus] = useState(null)
  const [loadingSkus, setLoadingSkus] = useState(true)
  const [skuError, setSkuError] = useState('')
  const [skuEditor, setSkuEditor] = useState(false)
  const requestRef = useRef(null)
  const skuRequestRef = useRef(null)

  const loadSuppliers = useCallback(async () => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setLoadingSuppliers(true)
    setSupplierError('')
    try {
      const list = await api.suppliers.list(controller.signal)
      if (!controller.signal.aborted) setSuppliers(list)
    } catch (err) {
      if (!controller.signal.aborted) setSupplierError(err.message)
    } finally {
      if (!controller.signal.aborted) setLoadingSuppliers(false)
    }
  }, [api])

  const loadSkus = useCallback(async () => {
    skuRequestRef.current?.abort()
    const controller = new AbortController()
    skuRequestRef.current = controller
    setLoadingSkus(true)
    setSkuError('')
    try {
      const list = await api.skus.list(null, controller.signal)
      if (!controller.signal.aborted) setSkus(list)
    } catch (err) {
      if (!controller.signal.aborted) setSkuError(err.message)
    } finally {
      if (!controller.signal.aborted) setLoadingSkus(false)
    }
  }, [api])

  useEffect(() => {
    loadSuppliers()
    loadSkus()
    return () => {
      requestRef.current?.abort()
      skuRequestRef.current?.abort()
    }
  }, [loadSuppliers, loadSkus])

  async function saveSku(payload) {
    const created = await api.skus.create(payload)
    setSkuEditor(false)
    onNotice({ message: `SKU ${created.skuCode} added successfully.` })
    await loadSkus()
  }

  async function saveSupplier(payload, editing) {
    const saved = await api.suppliers.save(payload, editing)
    setSupplierEditor(null)
    onNotice({
      message: `${saved.name} ${editing ? 'updated' : 'added'} successfully.`,
    })
    await loadSuppliers()
  }

  async function removeSupplier() {
    setDeleteBusy(true)
    setDeleteError('')
    try {
      await api.suppliers.remove(deletingSupplier.id)
      onNotice({
        message: `${deletingSupplier.name} deleted successfully.`,
      })
      setDeletingSupplier(null)
      await loadSuppliers()
    } catch (err) {
      setDeleteError(err.message)
    } finally {
      setDeleteBusy(false)
    }
  }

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
    refreshView,
    openEditor,
    openNewEditor,
    confirmDelete,
  } = workspace

  return (
    <>
      <PageHeader
        title="Products & Suppliers"
        updated={updated}
        error={error || supplierError || skuError}
      />
      <m.section
        variants={rise}
        className="stats-grid"
        aria-label="Catalog and supplier summary"
      >
        <article className="glass stat-card">
          <div className="stat-top">
            <span className="stat-icon">
              <Package size={19} strokeWidth={1.8} />
            </span>
            <h2>Total Products</h2>
          </div>
          <strong>
            <AnimatedNumber value={stats?.products} />
          </strong>
          <p>Distinct products in your catalog</p>
        </article>
        <article className="glass stat-card">
          <div className="stat-top">
            <span className="stat-icon">
              <Layers3 size={19} strokeWidth={1.8} />
            </span>
            <h2>Categories</h2>
          </div>
          <strong>
            <AnimatedNumber value={stats?.categories} />
          </strong>
          <p>Distinct inventory categories</p>
        </article>
        <article className="glass stat-card">
          <div className="stat-top">
            <span className="stat-icon">
              <Factory size={19} strokeWidth={1.8} />
            </span>
            <h2>Registered Suppliers</h2>
          </div>
          <strong>
            <AnimatedNumber value={suppliers?.length} />
          </strong>
          <p>Active vendors in SQLite</p>
        </article>
      </m.section>

      <m.section
        variants={rise}
        className="inventory-card glass"
        aria-labelledby="catalog-section-heading"
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              {tab === 'suppliers' ? <Factory size={19} /> : <Table2 size={19} />}
            </span>
            <div>
              <h2 id="catalog-section-heading">
                {tab === 'suppliers'
                  ? 'Suppliers Directory'
                  : tab === 'skus'
                    ? 'Product SKUs'
                    : 'Product Catalog'}
              </h2>
              <p className="showing-summary">
                {tab === 'suppliers'
                  ? loadingSuppliers
                    ? 'Updating…'
                    : suppliers === null
                      ? '— suppliers'
                      : `${number(suppliers.length)} ${suppliers.length === 1 ? 'supplier' : 'suppliers'}`
                  : tab === 'skus'
                    ? loadingSkus
                      ? 'Updating…'
                      : skus === null
                        ? '— SKUs'
                        : `${number(skus.length)} ${skus.length === 1 ? 'SKU' : 'SKUs'}`
                    : loading
                      ? 'Updating…'
                      : all === null
                        ? '— items'
                        : `${number(rows.length)} ${rows.length === 1 ? 'item' : 'items'}`}
              </p>
            </div>
          </div>
          <div className="department-actions">
            <div className="segmented-tabs" role="tablist" aria-label="Catalog views">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'suppliers'}
                className={`button small ${tab === 'suppliers' ? 'primary' : 'secondary'}`}
                onClick={() => setTab('suppliers')}
              >
                Suppliers
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'skus'}
                className={`button small ${tab === 'skus' ? 'primary' : 'secondary'}`}
                onClick={() => setTab('skus')}
              >
                SKUs
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'products'}
                className={`button small ${tab === 'products' ? 'primary' : 'secondary'}`}
                onClick={() => setTab('products')}
              >
                Products
              </button>
            </div>
            {tab === 'suppliers' ? (
              <button
                type="button"
                className="button primary"
                onClick={() => setSupplierEditor({})}
              >
                <Plus size={17} />
                Add Supplier
              </button>
            ) : tab === 'skus' ? (
              <button
                type="button"
                className="button primary"
                onClick={() => setSkuEditor(true)}
                disabled={!all?.length}
              >
                <Plus size={17} />
                Add SKU
              </button>
            ) : (
              <button
                type="button"
                className="button primary"
                onClick={openNewEditor}
              >
                <Plus size={17} />
                Add Product
              </button>
            )}
          </div>
        </div>

        {tab === 'suppliers' ? (
          <>
            {supplierError && suppliers !== null && (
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
                <span>{supplierError}</span>
                <button
                  type="button"
                  className="button small secondary"
                  disabled={loadingSuppliers}
                  onClick={loadSuppliers}
                >
                  Retry
                </button>
              </div>
            )}
            {loadingSuppliers && suppliers === null ? (
              <div className="loading-state" role="status">
                <h3>Loading suppliers</h3>
                <p>Fetching vendor records from your API.</p>
              </div>
            ) : supplierError && suppliers === null ? (
              <div className="empty-state" role="alert">
                <span className="empty-icon">
                  <Factory size={25} strokeWidth={1.6} />
                </span>
                <h3>Could not load suppliers</h3>
                <p>{supplierError}</p>
                <button
                  type="button"
                  className="button small primary"
                  disabled={loadingSuppliers}
                  onClick={loadSuppliers}
                >
                  Retry
                </button>
              </div>
            ) : suppliers && suppliers.length > 0 ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Supplier</th>
                      <th scope="col">Contact</th>
                      <th scope="col">Email</th>
                      <th scope="col">Phone</th>
                      <th scope="col" className="numeric">
                        Lead Time
                      </th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suppliers.map((supplier) => (
                      <tr key={supplier.id}>
                        <td>
                          <strong>{supplier.name}</strong>{' '}
                          <span className="muted">#{supplier.id}</span>
                        </td>
                        <td>{supplier.contactName || '—'}</td>
                        <td>{supplier.email || '—'}</td>
                        <td>{supplier.phone || '—'}</td>
                        <td className="numeric">
                          {number(supplier.leadTimeDays)} d
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="icon-button"
                              title="Edit Supplier"
                              aria-label={`Edit Supplier: ${supplier.name}`}
                              onClick={() => setSupplierEditor({ supplier })}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              className="icon-button delete-button"
                              title="Delete Supplier"
                              aria-label={`Delete Supplier: ${supplier.name}`}
                              onClick={() => {
                                setDeletingSupplier(supplier)
                                setDeleteError('')
                              }}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">
                <span className="empty-icon">
                  <Factory size={25} strokeWidth={1.6} />
                </span>
                <h3>No suppliers registered yet</h3>
                <p>
                  Add your first supplier to prepare for inbound shipments and
                  SKU mappings.
                </p>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => setSupplierEditor({})}
                >
                  <Plus size={16} />
                  Add Supplier
                </button>
              </div>
            )}
          </>
        ) : tab === 'skus' ? (
          <>
            {skuError && skus !== null && (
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
                <span>{skuError}</span>
                <button
                  type="button"
                  className="button small secondary"
                  disabled={loadingSkus}
                  onClick={loadSkus}
                >
                  Retry
                </button>
              </div>
            )}
            {loadingSkus && skus === null ? (
              <div className="loading-state" role="status">
                <h3>Loading SKUs</h3>
                <p>Fetching supplier SKU mappings from SQLite.</p>
              </div>
            ) : skuError && skus === null ? (
              <div className="empty-state" role="alert">
                <span className="empty-icon">
                  <Package size={25} strokeWidth={1.6} />
                </span>
                <h3>Could not load SKUs</h3>
                <p>{skuError}</p>
                <button
                  type="button"
                  className="button small primary"
                  disabled={loadingSkus}
                  onClick={loadSkus}
                >
                  Retry
                </button>
              </div>
            ) : skus && skus.length > 0 ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">SKU Code</th>
                      <th scope="col">Product</th>
                      <th scope="col">Supplier</th>
                      <th scope="col">Unit / Pack</th>
                      <th scope="col">Barcode</th>
                    </tr>
                  </thead>
                  <tbody>
                    {skus.map((sku) => {
                      const prod = (all || []).find((p) => p.id === sku.productId)
                      const sup = (suppliers || []).find((s) => s.id === sku.supplierId)
                      return (
                        <tr key={sku.id}>
                          <td>
                            <code>{sku.skuCode}</code>
                          </td>
                          <td>
                            {prod ? prod.name : `Product #${sku.productId}`}
                          </td>
                          <td>{sup ? sup.name : 'Any / Warehouse'}</td>
                          <td>
                            {sku.unitsPerPack} × {sku.unitLabel}
                          </td>
                          <td>{sku.barcodeValue || '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">
                <h3>No SKUs registered yet</h3>
                <p>Register a SKU mapped to a product before creating shipments.</p>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => setSkuEditor(true)}
                  disabled={!all?.length}
                >
                  <Plus size={16} />
                  Add SKU
                </button>
              </div>
            )}
          </>
        ) : (
          <>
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
            {error && (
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
                  onClick={refreshView}
                >
                  Retry
                </button>
              </div>
            )}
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
                {loading
                  ? 'Updating inventory…'
                  : all === null
                    ? 'Waiting for inventory data'
                    : view === 'all'
                      ? `Showing ${number(rows.length)} of ${number(all.length)} products`
                      : `${viewLabels[view]} · ${number(rows.length)} ${rows.length === 1 ? 'result' : 'results'}`}
              </span>
            </div>
          </>
        )}
      </m.section>

      {supplierEditor && (
        <SupplierForm
          supplier={supplierEditor.supplier}
          onClose={() => setSupplierEditor(null)}
          onSave={saveSupplier}
        />
      )}

      {skuEditor && (
        <SkuForm
          products={all || []}
          suppliers={suppliers || []}
          onClose={() => setSkuEditor(false)}
          onSave={saveSku}
        />
      )}

      {deletingSupplier && (
        <Dialog
          title="Delete Supplier"
          eyebrow="Suppliers / Remove vendor"
          onClose={() => setDeletingSupplier(null)}
          busy={deleteBusy}
          className="delete-dialog"
        >
          <div className="delete-icon">
            <TriangleAlert size={26} />
          </div>
          <p className="dialog-description">
            Delete <strong>{deletingSupplier.name}</strong> (#
            {deletingSupplier.id})? Suppliers referenced by existing shipments
            cannot be removed.
          </p>
          {deleteError && (
            <p className="inline-error" role="alert">
              {deleteError}
            </p>
          )}
          <div className="dialog-footer">
            <button
              type="button"
              className="button secondary"
              onClick={() => setDeletingSupplier(null)}
              data-initial-focus
              disabled={deleteBusy}
            >
              Cancel
            </button>
            <button
              type="button"
              className="button danger"
              onClick={removeSupplier}
              disabled={deleteBusy}
            >
              {deleteBusy && <LoaderCircle size={16} className="spin" />}
              {deleteBusy ? 'Deleting…' : 'Delete Supplier'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}

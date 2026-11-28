import { memo, useEffect, useRef, useState } from 'react'
import { AnimatePresence, m, useIsPresent } from 'motion/react'
import {
  MoveHorizontal,
  PackageOpen,
  Pencil,
  PlugZap,
  Plus,
  SearchX,
  Trash2,
} from 'lucide-react'
import { isLow, number, price } from '../domain.js'
import { useMotionTiming } from '../motion.js'

const ProductRow = memo(function ProductRow({
  product,
  loading,
  onEdit,
  onDelete,
  timing,
}) {
  const present = useIsPresent()
  const low = isLow(product)
  const status = product.quantity === 0 ? 'out' : low ? 'warning' : 'healthy'
  return (
    <m.tr
      layout={timing.reduced ? false : 'position'}
      layoutDependency={product}
      initial={timing.reduced ? false : { opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0, scaleY: 1 }}
      exit={{ opacity: 0, scaleY: 0.12, transition: timing.remove }}
      transition={timing.row}
      inert={!present}
    >
      <td>
        <div className="product-cell">
          <span
            className={`product-avatar tone-${product.id % 4}`}
            aria-hidden="true"
          >
            {product.name.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <strong>{product.name}</strong>
            <span>#{product.id}</span>
          </div>
        </div>
      </td>
      <td>
        <span className="category-label">
          {product.category || 'Uncategorized'}
        </span>
      </td>
      <td className="numeric price">{price(product.price)}</td>
      <td className={`numeric quantity ${status}`}>
        {number(product.quantity)}
      </td>
      <td className="numeric muted">{number(product.minStock)}</td>
      <td>
        <span className={`badge ${status}`}>
          <i />
          {status === 'out' ? 'Out of stock' : low ? 'Low stock' : 'In stock'}
        </span>
      </td>
      <td>
        <div className="row-actions">
          <button
            className="icon-button"
            title="Edit Product"
            aria-label={`Edit Product: ${product.name}`}
            onClick={() => onEdit(product)}
            disabled={loading}
          >
            <Pencil size={15} />
          </button>
          <button
            className="icon-button delete-button"
            title="Delete Product"
            aria-label={`Delete Product: ${product.name}`}
            onClick={() => onDelete(product)}
            disabled={loading}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </td>
    </m.tr>
  )
})

function TableState({ loaded, loading, view, onAdd, onReset }) {
  if (!loaded && loading)
    return (
      <div className="loading-state" role="status">
        <h3>Getting your inventory ready</h3>
        <p>Fetching the latest products from your API.</p>
        <div className="skeleton-rows" aria-hidden="true">
          {[0, 1, 2].map((row) => (
            <div key={row}>
              <i />
              <i />
              <i />
              <i />
            </div>
          ))}
        </div>
      </div>
    )
  const Icon = !loaded ? PlugZap : view === 'all' ? PackageOpen : SearchX
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={25} strokeWidth={1.6} />
      </span>
      <h3>
        {!loaded
          ? 'Your inventory starts with a connection'
          : view === 'all'
            ? 'A fresh start for your inventory'
            : view === 'low'
              ? 'All products are above minimum stock'
              : 'No matching products'}
      </h3>
      <p>
        {!loaded
          ? 'Connect your inventory API to see products and stock levels.'
          : view === 'all'
            ? 'Add your first product to start tracking stock.'
            : 'Try a different view or return to your full inventory.'}
      </p>
      {loaded && (
        <button
          className="button secondary"
          onClick={view === 'all' ? onAdd : onReset}
        >
          {view === 'all' ? (
            <>
              <Plus size={15} /> Add Product
            </>
          ) : (
            'Back to Dashboard'
          )}
        </button>
      )}
    </div>
  )
}

export default function ProductTable({
  products,
  loading,
  loaded,
  failed,
  onEdit,
  onDelete,
  onAdd,
  onReset,
  view,
  query,
}) {
  const scrollRef = useRef(null)
  const [overflows, setOverflows] = useState(false)
  const timing = useMotionTiming()
  useEffect(() => {
    const element = scrollRef.current
    const update = () =>
      setOverflows(element.scrollWidth > element.clientWidth + 1)
    const observer = new ResizeObserver(update)
    observer.observe(element)
    observer.observe(element.querySelector('table'))
    update()
    return () => observer.disconnect()
  }, [])
  // A new filter replaces its result immediately. Edits within a result keep row identity for exits and reordering.
  const resultGroup =
    view === 'search' || view === 'name'
      ? `${view}:${query}`
      : view === 'lowest' || view === 'low'
        ? view
        : 'catalog'
  const hint = overflows && products.length > 0
  return (
    <>
      <div
        ref={scrollRef}
        className={`table-scroll ${loading && loaded ? 'updating' : ''}`}
        tabIndex={overflows ? 0 : undefined}
        role="region"
        aria-label="Scrollable product table"
        aria-describedby={hint ? 'table-scroll-hint' : undefined}
      >
        <table>
          <caption className="sr-only">
            Inventory products. {failed ? 'Last successfully loaded data.' : ''}{' '}
            Prices use the currency defined by your inventory.
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                aria-sort={view === 'id' ? 'ascending' : undefined}
              >
                Product
              </th>
              <th scope="col">Category</th>
              <th
                scope="col"
                className="numeric"
                aria-sort={view === 'price' ? 'ascending' : undefined}
              >
                Price
              </th>
              <th scope="col" className="numeric">
                Quantity
              </th>
              <th scope="col" className="numeric">
                Min. stock
              </th>
              <th scope="col">Status</th>
              <th scope="col" className="actions-heading">
                Actions
              </th>
            </tr>
          </thead>
          <m.tbody
            key={resultGroup}
            initial={timing.reduced ? false : { opacity: 0.75 }}
            animate={{ opacity: 1 }}
            transition={timing.row}
          >
            <AnimatePresence initial={false}>
              {products.map((product) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  loading={loading}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  timing={timing}
                />
              ))}
            </AnimatePresence>
          </m.tbody>
        </table>
      </div>
      {!products.length && (
        <TableState
          loaded={loaded}
          loading={loading}
          view={view}
          onAdd={onAdd}
          onReset={onReset}
        />
      )}
      {hint && (
        <p className="table-scroll-hint" id="table-scroll-hint">
          <MoveHorizontal size={15} aria-hidden="true" />
          Scroll horizontally to see all columns and product actions.
        </p>
      )}
    </>
  )
}

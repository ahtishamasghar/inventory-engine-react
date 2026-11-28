import {
  ArrowDownNarrowWide,
  ArrowUpDown,
  ChartNoAxesColumnDecreasing,
  ChevronDown,
  Search,
} from 'lucide-react'

const controls = [
  ['id', 'Sort by ID', ArrowDownNarrowWide],
  ['price', 'Sort by Price', ArrowUpDown],
  ['lowest', 'Lowest Stock', ChartNoAxesColumnDecreasing],
]

export default function InventoryToolbar({
  view,
  loading,
  search,
  searchMode,
  searchError,
  onSearchChange,
  onSubmit,
  onView,
}) {
  const byId = searchMode === 'id'
  return (
    <>
      <div className="inventory-toolbar">
        <form className="search-form" role="search" onSubmit={onSubmit}>
          <div className="search-box">
            <Search size={17} aria-hidden="true" />
            <div className="search-mode">
              <select
                aria-label="Search mode"
                value={searchMode}
                onChange={(event) => onSearchChange(search, event.target.value)}
              >
                <option value="id">By ID</option>
                <option value="name">By name</option>
              </select>
              <ChevronDown size={12} aria-hidden="true" />
            </div>
            <input
              aria-label={
                byId ? 'Product ID to search' : 'Product name to search'
              }
              aria-invalid={!!searchError}
              aria-describedby={searchError ? 'search-error' : undefined}
              inputMode={byId ? 'numeric' : 'text'}
              placeholder={byId ? 'Enter an ID…' : 'Enter a name…'}
              value={search}
              onChange={(event) =>
                onSearchChange(event.target.value, searchMode)
              }
            />
          </div>
          <button
            className="button search-button"
            aria-label={`Search by ${byId ? 'ID' : 'Name'}`}
            disabled={!search.trim()}
          >
            Search
          </button>
        </form>
        <div
          className="sort-controls"
          role="group"
          aria-label="Inventory views"
        >
          {controls.map(([target, label, Icon]) => (
            <button
              key={target}
              className="button tool"
              aria-pressed={view === target}
              onClick={() => onView(target)}
              disabled={loading}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>
      </div>
      {searchError && (
        <p id="search-error" className="search-error" role="alert">
          {searchError}
        </p>
      )}
    </>
  )
}

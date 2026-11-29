import { Menu, ChevronRight, PanelsTopLeft } from 'lucide-react'

export default function WorkspaceBar({
  view,
  configured,
  loading,
  error,
  mobileOpen,
  onMenu,
}) {
  const status = !configured
    ? 'Setup required'
    : loading
      ? 'Syncing'
      : error
        ? 'Connection issue'
        : 'API connected'
  const state =
    !configured || error ? 'offline' : loading ? 'pending' : 'online'
  return (
    <div className="workspace-bar">
      <div className="workspace-location">
        <button
          className="icon-button menu-button"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          aria-controls="mobile-navigation"
          aria-expanded={mobileOpen}
          onClick={onMenu}
        >
          <Menu size={20} />
        </button>
        <span className="workspace-brand">StockRoom</span>
        <span className="breadcrumb">
          <PanelsTopLeft size={15} />
          <span>Workspace</span>
          <ChevronRight size={13} />
          <strong>{view === 'low' ? 'Stock watch' : 'Dashboard'}</strong>
        </span>
      </div>
      <span className={`connection-state ${state}`} role="status">
        <i />
        {status}
      </span>
    </div>
  )
}

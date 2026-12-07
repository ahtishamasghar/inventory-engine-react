import { Menu, ChevronRight, PanelsTopLeft } from 'lucide-react'
import { getSectionMeta } from '../navigation.js'

export default function WorkspaceBar({
  section,
  workspaceName = 'StockRoom',
  configured,
  loading,
  error,
  mobileOpen,
  onMenu,
}) {
  const brand = (workspaceName || '').trim() || 'StockRoom'
  const meta = getSectionMeta(section)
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
        <span className="workspace-brand">{brand}</span>
        <span className="breadcrumb">
          <PanelsTopLeft size={15} />
          <span>Workspace</span>
          <ChevronRight size={13} />
          <span>{meta.groupLabel}</span>
          <ChevronRight size={13} />
          <strong>{meta.label}</strong>
        </span>
      </div>
      <span className={`connection-state ${state}`} role="status">
        <i />
        {status}
      </span>
    </div>
  )
}

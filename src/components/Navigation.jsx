import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup, m } from 'motion/react'
import {
  Box,
  LayoutDashboard,
  PackageSearch,
  Pin,
  PinOff,
  X,
} from 'lucide-react'
import { useMotionTiming } from '../motion.js'
import ModalSurface from './ModalSurface.jsx'
import ProjectResources from './ProjectResources.jsx'

const destinations = [
  { label: 'Dashboard', icon: LayoutDashboard, view: 'all' },
  { label: 'Stock watch', icon: PackageSearch, view: 'low' },
]
const pinKey = 'stockroom.navigation.pinned'

function Brand({ onHome }) {
  return (
    <a
      className="brand"
      href="#main"
      aria-label="StockRoom home"
      onClick={onHome}
    >
      <span className="brand-symbol">
        <Box size={24} strokeWidth={1.7} />
      </span>
      <span className="dock-label">StockRoom</span>
    </a>
  )
}

function NavigationItems({ view, lowCount, onNavigate, group }) {
  const timing = useMotionTiming()
  return (
    <LayoutGroup id={group}>
      <nav className="destinations" aria-label="Main navigation">
        <span className="dock-section-label">Workspace</span>
        {destinations.map(({ label, icon: Icon, view: target }) => {
          const active = target === 'low' ? view === 'low' : view !== 'low'
          return (
            <button
              type="button"
              key={target}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              data-tip={label}
              title={label}
              className={`nav-item${active ? ' active' : ''}`}
              onClick={() => onNavigate(target)}
            >
              {active && (
                <m.span
                  aria-hidden="true"
                  className="nav-indicator"
                  layoutId="destination"
                  transition={timing.dock}
                />
              )}
              <Icon size={20} />
              <span className="dock-label">{label}</span>
              {target === 'low' && lowCount != null && (
                <span className="nav-trailing nav-count">{lowCount}</span>
              )}
            </button>
          )
        })}
      </nav>
    </LayoutGroup>
  )
}

function Drawer({ view, lowCount, onClose, onNavigate }) {
  const start = useRef(null)
  useEffect(() => {
    const media = window.matchMedia('(min-width: 761px)')
    const closeOnDesktop = () => {
      if (media.matches) onClose()
    }
    media.addEventListener('change', closeOnDesktop)
    return () => media.removeEventListener('change', closeOnDesktop)
  }, [onClose])
  function choose(target) {
    onClose()
    onNavigate(target)
  }
  return (
    <ModalSurface
      id="mobile-navigation"
      drawer
      className="drawer"
      aria-label="Workspace navigation"
      onClose={onClose}
      onTouchStart={(event) => {
        const touch = event.touches[0]
        start.current = { x: touch.clientX, y: touch.clientY }
      }}
      onTouchCancel={() => {
        start.current = null
      }}
      onTouchEnd={(event) => {
        if (!start.current) return
        const touch = event.changedTouches[0]
        const dx = touch.clientX - start.current.x
        const dy = touch.clientY - start.current.y
        start.current = null
        if (dx < -56 && -dx > Math.abs(dy) * 1.3) onClose()
      }}
    >
      <div className="drawer-head">
        <Brand onHome={() => choose('all')} />
        <button
          className="icon-button"
          aria-label="Close navigation"
          onClick={onClose}
          data-initial-focus
        >
          <X size={19} />
        </button>
      </div>
      <NavigationItems
        view={view}
        lowCount={lowCount}
        onNavigate={choose}
        group="drawer"
      />
      <ProjectResources />
    </ModalSurface>
  )
}

export default function Navigation({
  view,
  lowCount,
  onNavigate,
  mobileOpen,
  onCloseMobile,
}) {
  const [pinned, setPinned] = useState(() => {
    try {
      return localStorage.getItem(pinKey) === 'true'
    } catch {
      return false
    }
  })
  const [open, setOpen] = useState(false)
  const dock = useRef(null)
  const timer = useRef(null)
  const timing = useMotionTiming()
  const expanded = pinned || open
  const PinIcon = pinned ? PinOff : Pin

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!open || pinned) return
    function dismiss(event) {
      if (!dock.current?.contains(event.target)) {
        clearTimeout(timer.current)
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open, pinned])

  function expand() {
    clearTimeout(timer.current)
    setOpen(true)
  }
  function collapseAfterLeave() {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      if (!dock.current?.querySelector(':focus-visible')) setOpen(false)
    }, 400)
  }
  function togglePin() {
    const next = !pinned
    setPinned(next)
    try {
      localStorage.setItem(pinKey, String(next))
    } catch {
      /* The pin still works for this session. */
    }
    setOpen(next)
  }

  return (
    <>
      <m.aside
        ref={dock}
        className="glass dock"
        aria-label="Workspace navigation"
        data-expanded={expanded}
        data-pinned={pinned}
        initial={false}
        animate={{ width: expanded ? 240 : 64 }}
        transition={timing.dock}
        onPointerEnter={(event) => {
          if (event.pointerType === 'touch') return
          clearTimeout(timer.current)
          timer.current = setTimeout(expand, 150)
        }}
        onPointerLeave={collapseAfterLeave}
        onPointerDown={expand}
        onFocus={(event) => {
          if (event.target.matches(':focus-visible')) expand()
        }}
        onBlur={(event) => {
          if (
            !event.currentTarget.contains(event.relatedTarget) &&
            !event.currentTarget.matches(':hover')
          )
            collapseAfterLeave()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            clearTimeout(timer.current)
            setOpen(false)
          }
        }}
      >
        <div className="sidebar-brand">
          <Brand onHome={() => onNavigate('all')} />
        </div>
        <NavigationItems
          view={view}
          lowCount={lowCount}
          onNavigate={onNavigate}
          group="dock"
        />
        <div className="dock-bottom">
          <button
            className="nav-item pin-button"
            aria-label={pinned ? 'Unpin navigation' : 'Pin navigation'}
            aria-pressed={pinned}
            data-tip={pinned ? 'Unpin navigation' : 'Pin navigation'}
            title={pinned ? 'Unpin navigation' : 'Pin navigation'}
            onClick={togglePin}
          >
            <PinIcon size={18} />
            <span className="dock-label">
              {pinned ? 'Unpin navigation' : 'Pin navigation'}
            </span>
          </button>
          <ProjectResources />
        </div>
      </m.aside>
      <AnimatePresence>
        {mobileOpen && (
          <Drawer
            key="navigation"
            view={view}
            lowCount={lowCount}
            onNavigate={onNavigate}
            onClose={onCloseMobile}
          />
        )}
      </AnimatePresence>
    </>
  )
}

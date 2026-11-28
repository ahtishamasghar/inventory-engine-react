import { useId } from 'react'
import { X } from 'lucide-react'
import ModalSurface from './ModalSurface.jsx'

export default function Dialog({
  title,
  eyebrow,
  children,
  onClose,
  busy,
  className = '',
}) {
  const titleId = useId()
  return (
    <ModalSurface
      className={`dialog ${className}`}
      aria-labelledby={titleId}
      onClose={onClose}
      busy={busy}
    >
      <div className="dialog-heading">
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <h2 id={titleId}>{title}</h2>
        </div>
        <button
          className="icon-button close-button"
          aria-label="Close dialog"
          disabled={busy}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      {children}
    </ModalSurface>
  )
}

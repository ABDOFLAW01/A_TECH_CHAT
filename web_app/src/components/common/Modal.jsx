import { X } from 'lucide-react'

export default function Modal({ title, onClose, children, dir = 'rtl' }) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-card" dir={dir}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose}><X size={19} /></button>
        </header>
        {children}
      </section>
    </div>
  )
}

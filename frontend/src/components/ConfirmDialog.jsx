import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmDialog({ title, description, children, confirmLabel = 'Confirm', busy = false, onConfirm, onClose, tone = 'danger' }) {
  return (
    <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="dialog-panel" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog-heading">
          <span className={`dialog-icon dialog-icon-${tone}`}><AlertTriangle size={19} /></span>
          <button className="icon-button" aria-label="Close dialog" onClick={onClose} disabled={busy}><X size={18} /></button>
        </div>
        <h2 id="dialog-title">{title}</h2>
        <p>{description}</p>
        {children}
        <div className="dialog-actions">
          <button className="button button-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={`button ${tone === 'danger' ? 'button-danger' : 'button-primary'}`} onClick={onConfirm} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
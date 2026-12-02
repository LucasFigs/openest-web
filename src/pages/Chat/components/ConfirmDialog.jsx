// Confirmação de ações sem volta (desfazer match, bloquear). Esc ou clique
// fora cancelam; o foco começa em "Cancelar" (a opção segura).
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './ProfilePanel.css';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  busy = false,
  Icon = null,
  onConfirm,
  onCancel,
}) {
  const cancelarRef = useRef(null);

  // Foco só ao ABRIR: re-renderizações do chat (mensagem nova, "digitando…")
  // não podem tirar o foco de onde a pessoa está.
  useEffect(() => {
    if (open) cancelarRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return createPortal(
    <div className="confirm-dialog-overlay" onClick={busy ? undefined : onCancel}>
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        data-testid="confirm-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        {Icon ? (
          <span className="confirm-dialog__icon" aria-hidden="true"><Icon size={22} /></span>
        ) : null}
        <h2 id="confirm-dialog-title">{title}</h2>
        <p id="confirm-dialog-message">{message}</p>
        <div className="confirm-dialog__actions">
          <button ref={cancelarRef} type="button" className="confirm-dialog__btn" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className="confirm-dialog__btn is-danger"
            onClick={onConfirm}
            disabled={busy}
            data-testid="confirm-dialog-confirm"
          >
            {busy ? 'Aguarde…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Aviso curto no tema do app (claro/escuro), no lugar do alert() do navegador.
// Desenhado pelo react-hot-toast (toast.custom) — ver services/feedback.js.
import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import './FeedbackToast.css';

const ICONES = { sucesso: CheckCircle2, erro: AlertCircle, info: Info };

export default function FeedbackToast({ tipo = 'info', texto, visivel = true, onClose }) {
  const Icone = ICONES[tipo] || Info;
  return (
    <div
      className={`feedback-toast is-${tipo} ${visivel ? 'is-in' : 'is-out'}`}
      role={tipo === 'erro' ? 'alert' : 'status'}
      data-testid={`feedback-${tipo}`}
    >
      <Icone size={18} aria-hidden="true" className="feedback-toast__icon" />
      <span className="feedback-toast__text">{texto}</span>
      <button type="button" className="feedback-toast__close" onClick={onClose} aria-label="Fechar aviso">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

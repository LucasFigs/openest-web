// "É um Match!" — mesmo padrão do mobile: as duas fotos lado a lado com um
// coração roxo no meio, "Abrir chat" (primário) e "Depois" (discreto).
// Usado em Quem curtiu você, no perfil de membro e no chat de grupo.
import React, { useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Heart, MessageCircle, Star } from 'lucide-react';
import { AuthContext } from '../../contexts/AuthContext';
import { Avatar } from '../../pages/Chat/components/ChatBits';
import { getUserAvatar } from '../../utils/avatar';
import './MatchCelebrationModal.css';


function Celebracao({ other = {}, onOpenChat, onClose, isSuperMatch = false }) {
  const { user } = useContext(AuthContext);
  const nome = other.name || 'essa pessoa';

  // Esc fecha só este modal (não o perfil que pode estar por baixo).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <div className="match-celebration-overlay" onClick={(e) => { e.stopPropagation(); onClose?.(); }}>
      <div
        className="match-celebration"
        role="dialog"
        aria-modal="true"
        aria-label="É um Match!"
        data-testid="match-celebration"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="match-celebration__photos">
          <span className="match-celebration__photo is-left" data-testid="match-celebration-me">
            <Avatar src={getUserAvatar(user)} name={user?.name || 'Você'} size={96} />
          </span>
          <span className="match-celebration__photo is-right" data-testid="match-celebration-other">
            <Avatar src={getUserAvatar(other)} name={nome} size={96} />
          </span>
          <span className="match-celebration__heart" aria-hidden="true"><Heart size={20} fill="currentColor" /></span>
        </div>
        {isSuperMatch ? (
          <span className="match-celebration__super" data-testid="match-celebration-super">
            <Star size={13} fill="currentColor" aria-hidden="true" /> Super Match
          </span>
        ) : null}
        <h2>É um Match!</h2>
        <p>Você e <strong>{nome}</strong> curtiram um ao outro. Agora vocês já podem conversar no privado.</p>
        {onOpenChat ? (
          <button type="button" className="match-celebration__primary" onClick={onOpenChat} data-testid="match-open-chat">
            <MessageCircle size={18} aria-hidden="true" /> Abrir chat
          </button>
        ) : null}
        <button type="button" className="match-celebration__secondary" onClick={onClose} data-testid="match-later">Depois</button>
      </div>
    </div>,
    document.body,
  );
}

export default function MatchCelebrationModal({ open, ...props }) {
  return open ? <Celebracao {...props} /> : null;
}

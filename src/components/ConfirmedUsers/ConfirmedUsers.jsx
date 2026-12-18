// Quem confirmou presença (eventos da comunidade e Encontros):
//   <ConfirmedPreview>  avatares sobrepostos + "Vão: Ana, Bia e mais 2" (abre a lista)
//   <WhoIsGoingModal>   lista "Quem vai"; clicar numa pessoa abre o perfil
//                       dela (Stories + Curtir / Dar Match).
import React, { useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, X } from 'lucide-react';
import { AuthContext } from '../../contexts/AuthContext';
import { Avatar } from '../../pages/Chat/components/ChatBits';
import { ProfileBadge } from '../../pages/Communities/communityBits';
import MemberProfileModal from '../MemberProfile/MemberProfileModal';
import { nomesConfirmados } from './confirmados';
import './ConfirmedUsers.css';

export function AvatarStack({ users = [], max = 3, size = 26 }) {
  const visiveis = users.slice(0, max);
  const resto = users.length - visiveis.length;
  return (
    <span className="avatar-stack" aria-hidden="true">
      {visiveis.map((u) => <Avatar key={u.id} src={u.avatar} name={u.name} size={size} className="avatar-stack__item" />)}
      {resto > 0 ? <span className="avatar-stack__more" style={{ width: size, height: size }}>+{resto}</span> : null}
    </span>
  );
}

export function ConfirmedPreview({ users = [], prefix = 'Vão', onOpen, testId }) {
  const { user } = useContext(AuthContext);
  if (!users.length) return null;
  const texto = `${prefix}: ${nomesConfirmados(users, user?.id)}`;
  return (
    <button
      type="button"
      className="confirmed-preview"
      onClick={(e) => { e.stopPropagation(); onOpen?.(); }}
      data-testid={testId}
      aria-label={`${texto}. Ver quem vai`}
    >
      <AvatarStack users={users} />
      <span className="confirmed-preview__text">{texto}</span>
      <ChevronRight size={15} aria-hidden="true" />
    </button>
  );
}

function WhoIsGoing({ title = 'Quem vai', subtitle, users = [], communityId, communityName, onClose }) {
  const { user } = useContext(AuthContext);
  const meuId = user?.id ? String(user.id) : '';
  const [perfil, setPerfil] = useState(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !perfil) onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, perfil]);

  return createPortal(
    <div className="community-modal-overlay" onClick={onClose}>
      <div className="community-modal" role="dialog" aria-modal="true" aria-label={title} data-testid="who-is-going" onClick={(e) => e.stopPropagation()}>
        <header className="community-modal__header">
          <div>
            <h2>{title}</h2>
            <p>{subtitle || `${users.length} confirmado${users.length === 1 ? '' : 's'}`}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={20} aria-hidden="true" /></button>
        </header>
        <div className="community-modal__body">
          <ul className="members-list">
            {users.map((u) => {
              const souEu = String(u.id) === meuId;
              const conteudo = (
                <>
                  <Avatar src={u.avatar} name={u.name} size={40} />
                  <span className="member-row__texts">
                    <strong>{souEu ? `${u.name} (você)` : u.name}</strong>
                    <ProfileBadge label={u.relationship_label} />
                    {u.status === 'pending' ? <span className="who-going__pending">Aguardando</span> : null}
                  </span>
                </>
              );
              return (
                <li key={u.id} className="member-row">
                  {souEu ? conteudo : (
                    <button type="button" className="member-row__open" onClick={() => setPerfil(u)} data-testid={`going-${u.id}`} aria-label={`Ver perfil de ${u.name}`}>
                      {conteudo}
                      <ChevronRight size={16} aria-hidden="true" className="member-row__chevron" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <MemberProfileModal
        open={!!perfil}
        userId={perfil?.id}
        name={perfil?.name}
        communityId={communityId}
        communityName={communityName}
        onClose={() => setPerfil(null)}
      />
    </div>,
    document.body,
  );
}

export function WhoIsGoingModal({ open, ...props }) {
  return open ? <WhoIsGoing {...props} /> : null;
}

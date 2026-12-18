// Painel do perfil de quem está do outro lado da conversa (3ª coluna do chat
// no desktop; gaveta em telas menores). Fotos no padrão Stories no topo,
// dados com rolagem própria e as ações de segurança fixas no rodapé.
import React from 'react';
import { EyeOff, HeartCrack, MapPin, ShieldAlert, UserRound, Users, X } from 'lucide-react';
import ProfileStories from './ProfileStories';
import './ProfilePanel.css';

const LOCALIZACAO_OCULTA = 'Localização oculta · Perto de você';

export default function ProfilePanel({
  id,
  profile,
  fallback,
  variant = 'column',
  paused = false,
  onClose,
  onUnmatch,
  onSafety,
}) {
  const perfil = profile || {};
  const nome = perfil.name || fallback?.name || 'Perfil';
  // API antiga (sem other_user): mostra ao menos a foto da conversa.
  const fotos = Array.isArray(perfil.photos) && perfil.photos.length
    ? perfil.photos
    : (fallback?.avatar && !/ui-avatars\.com/.test(fallback.avatar) ? [fallback.avatar] : []);
  const temIdade = Number.isFinite(perfil.age);

  let localizacao = null;
  if (perfil.is_discreet) {
    localizacao = (
      <p className="profile-panel__location is-hidden" data-testid="profile-location">
        <EyeOff size={15} aria-hidden="true" /> {perfil.location_label || LOCALIZACAO_OCULTA}
      </p>
    );
  } else if (perfil.location_label) {
    localizacao = (
      <p className="profile-panel__location" data-testid="profile-location">
        <MapPin size={15} aria-hidden="true" /> {perfil.location_label}
      </p>
    );
  }

  return (
    <aside
      id={id}
      className={`profile-panel profile-panel--${variant}`}
      aria-label={`Perfil de ${nome}`}
      data-testid="profile-panel"
    >
      <div className="profile-panel__scroll">
        <div className="profile-panel__media">
          {/* key: trocar de conversa volta para a 1ª foto, com a barra zerada */}
          <ProfileStories key={perfil.id || nome} photos={fotos} name={nome} paused={paused} />
          {onClose ? (
            <button type="button" className="profile-panel__close" onClick={onClose} aria-label="Fechar perfil">
              <X size={18} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="profile-panel__info">
          <h2 className="profile-panel__name">
            <span>{nome}</span>
            {temIdade ? <span className="profile-panel__age">{perfil.age}</span> : null}
          </h2>

          {perfil.relationship_label || perfil.gender ? (
            <div className="profile-panel__chips">
              {perfil.relationship_label ? (
                <span className="profile-chip profile-chip--accent" title="Formato de relacionamento">
                  <Users size={14} aria-hidden="true" /> {perfil.relationship_label}
                </span>
              ) : null}
              {perfil.gender ? (
                <span className="profile-chip" title="Identidade de gênero">
                  <UserRound size={14} aria-hidden="true" /> {perfil.gender}
                </span>
              ) : null}
            </div>
          ) : null}

          {localizacao}

          <section className="profile-panel__section" aria-label="Sobre">
            <h3>Sobre</h3>
            {perfil.bio ? (
              <p className="profile-panel__bio">{perfil.bio}</p>
            ) : (
              <p className="profile-panel__bio is-empty">{nome} ainda não escreveu uma bio.</p>
            )}
          </section>
        </div>
      </div>

      <footer className="profile-panel__actions">
        <button type="button" className="profile-action" onClick={onUnmatch} data-testid="profile-unmatch">
          <HeartCrack size={18} aria-hidden="true" /> Desfazer match
        </button>
        <button type="button" className="profile-action profile-action--danger" onClick={onSafety} data-testid="profile-safety">
          <ShieldAlert size={18} aria-hidden="true" /> Denunciar / Bloquear
        </button>
      </footer>
    </aside>
  );
}

// Peças visuais pequenas das Comunidades: avatar (quadrado arredondado, como
// no WhatsApp), selo do tipo de perfil e selo de privacidade.
import React, { useState } from 'react';
import { Lock, Globe, ShieldCheck } from 'lucide-react';
import { iniciais } from './communityUtils';

export function CommunityAvatar({ src, name, size = 48, className = '' }) {
  const [falhou, setFalhou] = useState(false);
  const estilo = { width: size, height: size, fontSize: Math.round(size / 2.7), borderRadius: Math.round(size * 0.28) };
  if (src && !falhou) {
    return <img src={src} alt="" className={`community-avatar ${className}`} style={estilo} onError={() => setFalhou(true)} draggable={false} />;
  }
  return <span className={`community-avatar community-avatar--initials ${className}`} style={estilo} aria-hidden="true">{iniciais(name)}</span>;
}

// Tipo de perfil ao lado do nome: Casal / Individual / Grupo.
export function ProfileBadge({ label }) {
  if (!label) return null;
  const tom = /casal/i.test(label) ? 'is-couple' : /grupo/i.test(label) ? 'is-group' : '';
  return <span className={`profile-badge ${tom}`}>{label}</span>;
}

const PRIVACIDADE = {
  open: { Icon: Globe, label: 'Aberta' },
  approval: { Icon: ShieldCheck, label: 'Sob aprovação' },
  invite_only: { Icon: Lock, label: 'Somente convite' },
};
export function PrivacyChip({ value }) {
  const p = PRIVACIDADE[value] || PRIVACIDADE.open;
  const Icon = p.Icon;
  return <span className="community-chip"><Icon size={13} aria-hidden="true" /> {p.label}</span>;
}

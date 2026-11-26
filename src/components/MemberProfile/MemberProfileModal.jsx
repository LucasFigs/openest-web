// Perfil de outra pessoa (membro de comunidade, autor de mensagem, quem
// curtiu ou quem vai a um evento): fotos no padrão Stories e, ao lado, nome,
// idade, formato, comunidade em comum, bio e o botão conforme a relação:
//   'none' → Curtir / Dar Match · 'liked_me' → Curtir de volta (Dar Match)
//   'liked_by_me' → Curtida enviada · 'matched' → Abrir chat privado
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Check, Heart, Loader2, MessageCircle, Users, X } from 'lucide-react';
import ProfileStories from '../../pages/Chat/components/ProfileStories';
import '../../pages/Chat/components/ProfilePanel.css';
import likesService, { acaoDaRelacao, enviarCurtida, mensagemDeErro } from '../../services/likesService';
import MatchCelebrationModal from '../MatchCelebration/MatchCelebrationModal';
import './MemberProfileModal.css';

const ICONES = { like: Heart, like_back: Heart, sent: Check, chat: MessageCircle };

function Conteudo({ userId, name, communityId, communityName, onClose, onRelationChange }) {
  const navigate = useNavigate();
  const [estado, setEstado] = useState({ loading: true, perfil: null, erro: '' });
  const [relacao, setRelacao] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState(null); // { texto, erro }
  const [celebrar, setCelebrar] = useState(false); // "É um Match!" por cima do perfil

  useEffect(() => {
    let ativo = true;
    likesService.profile(userId)
      .then((perfil) => {
        if (!ativo) return;
        setEstado({ loading: false, perfil, erro: '' });
        setRelacao({ relationshipWithMe: perfil?.relationshipWithMe || 'none', conversationId: perfil?.conversationId ?? null });
      })
      .catch((err) => { if (ativo) setEstado({ loading: false, perfil: null, erro: mensagemDeErro(err, 'Não foi possível carregar o perfil.') }); });
    return () => { ativo = false; };
  }, [userId]);

  // Esc fecha só este modal (não o de participantes que está por baixo).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const perfil = estado.perfil;
  const nome = perfil?.name || name || 'Perfil';
  const acao = acaoDaRelacao(relacao?.relationshipWithMe);
  const comum = communityName || perfil?.commonCommunities?.[0]?.name || null;

  const agir = async () => {
    if (!acao || acao.desativado || enviando) return;
    if (acao.key === 'chat') {
      onClose?.();
      navigate(`/chat/${relacao.conversationId}`);
      return;
    }
    setEnviando(true);
    try {
      const nova = await enviarCurtida(userId, { communityId });
      setRelacao(nova);
      onRelationChange?.(userId, nova);
      setAviso({
        texto: nova.relationshipWithMe === 'matched'
          ? `É um Match com ${nome}! Agora vocês podem conversar no privado.`
          : 'Curtida enviada! O usuário será notificado.',
      });
      if (nova.relationshipWithMe === 'matched') setCelebrar(true);
    } catch (err) {
      setAviso({ texto: mensagemDeErro(err), erro: true });
    } finally {
      setEnviando(false);
    }
  };

  const Icone = acao ? ICONES[acao.key] : null;
  return createPortal(
    <div className="member-profile-overlay" onClick={onClose}>
      <div
        className="member-profile"
        role="dialog"
        aria-modal="true"
        aria-label={`Perfil de ${nome}`}
        data-testid="member-profile-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="member-profile__close" onClick={onClose} aria-label="Fechar perfil">
          <X size={20} aria-hidden="true" />
        </button>
        <div className="member-profile__stories">
          {estado.loading ? (
            <div className="member-profile__loading"><Loader2 className="spin" size={28} aria-hidden="true" /></div>
          ) : (
            <ProfileStories photos={perfil?.photos || []} name={nome} />
          )}
        </div>
        <div className="member-profile__info">
          {estado.erro ? <p className="member-profile__error" role="alert">{estado.erro}</p> : null}
          <h2>{nome}{perfil?.age != null ? <span>, {perfil.age}</span> : null}</h2>
          <div className="member-profile__tags">
            {perfil?.relationship_label ? <span className="member-profile__badge">{perfil.relationship_label}</span> : null}
            {perfil?.location_label ? <span className="member-profile__muted">{perfil.location_label}</span> : null}
          </div>
          {comum ? (
            <p className="member-profile__community"><Users size={15} aria-hidden="true" /> Comunidade em comum: {comum}</p>
          ) : null}
          {perfil?.bio ? <p className="member-profile__bio">{perfil.bio}</p> : null}
          {aviso ? (
            <p className={`member-profile__feedback ${aviso.erro ? 'is-error' : ''}`} role="status" data-testid="member-profile-feedback">
              {aviso.texto}
            </p>
          ) : null}
          {acao && !estado.loading && !estado.erro ? (
            <button
              type="button"
              className={`member-profile__action ${acao.destaque ? 'is-highlight' : ''} ${acao.desativado ? 'is-done' : ''}`}
              onClick={agir}
              disabled={acao.desativado || enviando}
              data-testid={`member-profile-action-${acao.key}`}
            >
              {enviando ? <Loader2 className="spin" size={18} aria-hidden="true" /> : <Icone size={18} aria-hidden="true" fill={acao.key === 'like_back' ? 'currentColor' : 'none'} />}
              {acao.label}
            </button>
          ) : null}
        </div>
      </div>
      <MatchCelebrationModal
        open={celebrar}
        other={{ name: nome, avatar: perfil?.avatar || perfil?.photos?.[0] }}
        onOpenChat={relacao?.conversationId != null ? () => { setCelebrar(false); onClose?.(); navigate(`/chat/${relacao.conversationId}`); } : undefined}
        onClose={() => setCelebrar(false)}
      />
    </div>,
    document.body,
  );
}

export default function MemberProfileModal({ open, userId, ...props }) {
  return open && userId ? <Conteudo key={userId} userId={userId} {...props} /> : null;
}

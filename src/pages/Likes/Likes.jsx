// "Quem curtiu você" (/likes): perfis que curtiram você (pelo Descobrir ou por
// uma comunidade) e ainda não foram respondidos. Cada card tem foto, nome,
// idade, selo da comunidade de origem, "Ver fotos" (Stories) e os botões
// Passar (X) e Dar Match (♥). Atualiza sozinha ao chegar uma curtida nova.
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, Images, Loader2, MessageCircle, UsersRound, X } from 'lucide-react';
import { AuthContext } from '../../contexts/AuthContext';
import AppSidebar from '../../components/AppSidebar/AppSidebar';
import MemberProfileModal from '../../components/MemberProfile/MemberProfileModal';
import { Avatar } from '../Chat/components/ChatBits';
import { ProfileBadge } from '../Communities/communityBits';
import socket from '../../services/socket';
import likesService, { mensagemDeErro, setLikesCount } from '../../services/likesService';
import './Likes.css';

export default function Likes() {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const [likes, setLikes] = useState([]);
  const [estado, setEstado] = useState({ loading: true, erro: '' });
  const [ocupado, setOcupado] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [match, setMatch] = useState(null); // { like, conversationId }
  const [aviso, setAviso] = useState('');
  const timer = useRef(null);

  const mostrarAviso = (texto) => {
    setAviso(texto);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAviso(''), 3500);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const carregar = useCallback(() => {
    likesService.received()
      .then(({ likes: lista }) => { setLikes(lista); setEstado({ loading: false, erro: '' }); })
      .catch((err) => setEstado({ loading: false, erro: mensagemDeErro(err, 'Não foi possível carregar as curtidas.') }));
  }, []);

  useEffect(() => {
    carregar();
    socket.on('new_like_received', carregar);
    return () => socket.off('new_like_received', carregar);
  }, [carregar]);

  const tirar = (id) => setLikes((lista) => {
    const nova = lista.filter((l) => String(l.id) !== String(id));
    setLikesCount(nova.length);
    return nova;
  });
  const origem = (like) => (like.communityId ? { source: 'community', communityId: like.communityId } : {});

  const passar = async (like) => {
    setOcupado(like.id);
    try {
      await likesService.pass(like.id, origem(like));
      tirar(like.id);
    } catch (err) {
      mostrarAviso(mensagemDeErro(err));
    } finally {
      setOcupado(null);
    }
  };

  const curtir = async (like) => {
    setOcupado(like.id);
    try {
      const r = await likesService.like(like.id, origem(like));
      tirar(like.id);
      if (r?.matched) setMatch({ like, conversationId: r.conversationId ?? r.match?.conversationId ?? null });
    } catch (err) {
      mostrarAviso(mensagemDeErro(err));
    } finally {
      setOcupado(null);
    }
  };

  const total = likes.length;
  return (
    <div className="likes-page">
      <AppSidebar user={user} />
      <main className="likes-main" data-testid="likes-page">
        <header className="likes-header">
          <h1><Heart size={22} aria-hidden="true" /> Quem curtiu você</h1>
          <p>{estado.loading ? 'Carregando…' : total ? `${total} ${total === 1 ? 'curtida' : 'curtidas'} esperando resposta` : 'Nenhuma curtida nova'}</p>
        </header>

        {estado.loading ? (
          <p className="likes-state"><Loader2 size={18} className="likes-spin" aria-hidden="true" /> Carregando…</p>
        ) : total === 0 ? (
          <div className="likes-empty" data-testid="likes-empty">
            <span className="likes-empty__icon"><Heart size={28} aria-hidden="true" /></span>
            <h2>{estado.erro || 'Ninguém novo por aqui ainda'}</h2>
            <p>Quando alguém curtir você no Descobrir ou numa comunidade, aparece aqui para você dar Match de volta.</p>
          </div>
        ) : (
          <ul className="likes-grid">
            {likes.map((like) => (
              <li key={like.id} className="like-card" data-testid={`like-${like.id}`}>
                <button type="button" className="like-card__photo" onClick={() => setPerfil(like)} aria-label={`Ver fotos de ${like.name}`} data-testid={`like-photos-${like.id}`}>
                  {like.avatar ? <img src={like.avatar} alt="" /> : <Avatar name={like.name} size={96} />}
                  {like.photos?.length > 1 ? <span className="like-card__count"><Images size={12} aria-hidden="true" /> {like.photos.length}</span> : null}
                </button>
                <div className="like-card__body">
                  <strong>{like.name}{like.age != null ? `, ${like.age}` : ''}</strong>
                  <div className="like-card__tags">
                    <ProfileBadge label={like.relationship_label} />
                    {like.communityName ? (
                      <span className="like-card__community" data-testid={`like-community-${like.id}`}>
                        <UsersRound size={12} aria-hidden="true" /> {like.source === 'community' ? `Curtiu em ${like.communityName}` : like.communityName}
                      </span>
                    ) : null}
                  </div>
                  {like.bio ? <p>{like.bio}</p> : null}
                  <div className="like-card__actions">
                    <button type="button" className="like-btn like-btn--pass" onClick={() => passar(like)} disabled={ocupado === like.id} aria-label={`Passar ${like.name}`} data-testid={`like-pass-${like.id}`}>
                      <X size={22} aria-hidden="true" />
                    </button>
                    <button type="button" className="like-btn like-btn--match" onClick={() => curtir(like)} disabled={ocupado === like.id} aria-label={`Dar Match com ${like.name}`} data-testid={`like-match-${like.id}`}>
                      {ocupado === like.id ? <Loader2 size={20} className="likes-spin" aria-hidden="true" /> : <Heart size={20} fill="currentColor" aria-hidden="true" />}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>

      <MemberProfileModal
        open={!!perfil}
        userId={perfil?.id}
        name={perfil?.name}
        communityId={perfil?.communityId}
        communityName={perfil?.communityName}
        onClose={() => setPerfil(null)}
        onRelationChange={(id, nova) => { if (nova.relationshipWithMe === 'matched') tirar(id); }}
      />

      {match ? (
        <div className="likes-match-overlay" onClick={() => setMatch(null)}>
          <div className="likes-match" role="dialog" aria-modal="true" aria-label="É um Match" data-testid="likes-match" onClick={(e) => e.stopPropagation()}>
            <Heart size={36} fill="currentColor" aria-hidden="true" />
            <h2>É um Match!</h2>
            <p>Você e {match.like.name} agora podem conversar no privado.</p>
            <div className="likes-match__actions">
              <button type="button" className="like-btn-text" onClick={() => setMatch(null)}>Depois</button>
              {match.conversationId != null ? (
                <button type="button" className="like-btn-primary" onClick={() => navigate(`/chat/${match.conversationId}`)} data-testid="likes-open-chat">
                  <MessageCircle size={16} aria-hidden="true" /> Abrir chat
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      {aviso ? <div className="chat-toast" role="status">{aviso}</div> : null}
    </div>
  );
}

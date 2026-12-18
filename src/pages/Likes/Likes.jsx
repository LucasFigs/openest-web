// "Quem curtiu você" (/likes): perfis que curtiram você (pelo Descobrir ou por
// uma comunidade) e ainda não foram respondidos. Cada card tem foto, nome,
// idade, selo da comunidade de origem, "Ver fotos" (Stories) e os botões
// Passar (X) e Dar Match (♥). Atualiza sozinha ao chegar uma curtida nova.
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, Images, Loader2, Star, UsersRound, X } from 'lucide-react';
import { AuthContext } from '../../contexts/AuthContext';
import AppSidebar from '../../components/AppSidebar/AppSidebar';
import MemberProfileModal from '../../components/MemberProfile/MemberProfileModal';
import MatchCelebrationModal from '../../components/MatchCelebration/MatchCelebrationModal';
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
      // ★ Super Match fixo no topo (a API já ordena; aqui é a garantia).
      .then(({ likes: lista }) => { setLikes([...lista.filter((l) => l.is_super), ...lista.filter((l) => !l.is_super)]); setEstado({ loading: false, erro: '' }); })
      .catch((err) => setEstado({ loading: false, erro: mensagemDeErro(err, 'Não foi possível carregar as curtidas.') }));
  }, []);

  useEffect(() => {
    carregar();
    socket.on('new_like_received', carregar);
    return () => socket.off('new_like_received', carregar);
  }, [carregar]);

  // Updater PURO: só calcula a lista nova.
  const tirar = (id) => setLikes((lista) => lista.filter((l) => String(l.id) !== String(id)));

  // O badge da barra lateral acompanha a lista DEPOIS da renderização. Antes
  // ele era publicado de dentro do updater do setLikes: o React roda o updater
  // enquanto renderiza <Likes>, e o aviso aos ouvintes mudava o estado da
  // barra lateral no meio ("Cannot update a component while rendering a
  // different component"). Sem lista carregada (ou com erro) não publica.
  useEffect(() => {
    if (estado.loading || estado.erro) return;
    setLikesCount(likes.length);
  }, [likes, estado.loading, estado.erro]);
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
      if (r?.matched) setMatch({ like, conversationId: r.conversationId ?? r.match?.conversationId ?? null, isSuperMatch: Boolean(r.isSuperMatch || like.is_super) });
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
              <li key={like.id} className={`like-card ${like.is_super ? 'is-super' : ''}`} data-testid={`like-${like.id}`}>
                {like.is_super ? (
                  <span className="like-card__super" data-testid={`like-super-${like.id}`}><Star size={12} fill="currentColor" aria-hidden="true" /> Super Match</span>
                ) : null}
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

      <MatchCelebrationModal
        open={!!match}
        isSuperMatch={Boolean(match?.isSuperMatch)}
        other={{ name: match?.like?.name, avatar: match?.like?.avatar }}
        onOpenChat={match?.conversationId != null ? () => navigate(`/chat/${match.conversationId}`) : undefined}
        onClose={() => setMatch(null)}
      />
      {aviso ? <div className="chat-toast" role="status">{aviso}</div> : null}
    </div>
  );
}

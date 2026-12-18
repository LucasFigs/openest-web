import { Heart } from 'lucide-react';
import './NotificationListener.css';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import socket from '../../services/socket';
import { rotaComunidade } from '../../pages/Communities/communityRoutes';
import { refreshLikesCount, setLikesCount } from '../../services/likesService';

// Front-1 — Banner/toast de notificação estilo Instagram para o WEB.
// Escuta os eventos de socket `notification` (nova mensagem) e `new_match`
// emitidos pela openest-api e mostra um toast flutuante no topo com a foto
// (Cloudinary) do remetente, nome, prévia da mensagem, auto-fechamento em 4s e
// clique abrindo a conversa. Começa oculto: só surge com um evento real.
const AUTO_DISMISS_MS = 4000;

const avatarFallback = (name = 'Usuário') =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=7B1FA2&color=fff&size=120`;

export default function NotificationListener() {
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    function showToast({ name, message, avatar, conversationId, isMatch, path }) {
      // Não notifica a conversa que já está aberta na tela.
      if (conversationId != null && window.location.pathname.includes(`/chat/${conversationId}`)) return;
      // Destino do clique: a conversa ou outra tela (ex.: uma comunidade).
      const destino = path || (conversationId != null ? `/chat/${conversationId}` : null);

      toast.custom(
        (t) => (
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              toast.dismiss(t.id);
              if (destino) navigateRef.current(destino);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && destino) {
                toast.dismiss(t.id);
                navigateRef.current(destino);
              }
            }}
            className={`openest-toast ${t.visible ? 'is-in' : 'is-out'}`}
          >
            <div className="openest-toast__avatar">
              <img
                src={avatar || avatarFallback(name)}
                alt=""
                onError={(e) => { e.target.onerror = null; e.target.src = avatarFallback(name); }}
              />
              {isMatch && (
                <span className="openest-toast__match" aria-hidden="true">
                  <Heart size={10} fill="currentColor" />
                </span>
              )}
            </div>
            <div className="openest-toast__texts">
              <div className="openest-toast__name">{name}</div>
              <div className="openest-toast__message">{message}</div>
            </div>
          </div>
        ),
        { duration: AUTO_DISMISS_MS }
      );
    }

    function onNotification(payload = {}) {
      showToast({
        name: payload.sender_name || payload.title || 'Nova mensagem',
        message: payload.content || payload.body || 'Você recebeu uma nova mensagem',
        avatar: payload.sender_avatar || null,
        conversationId: payload.conversation_id ?? null,
      });
    }

    function onNewMatch(payload = {}) {
      showToast({
        name: payload.other_user_name || 'Novo match',
        message: 'Vocês deram match! Diga oi.',
        avatar: payload.other_user_avatar || null,
        conversationId: payload.conversation_id ?? null,
        isMatch: true,
      });
    }

    // ACK GLOBAL DE ENTREGA: vale em qualquer rota do sistema, mesmo que o
    // usuário não esteja no chat. Assim que o socket recebe a mensagem, ele
    // confirma ao servidor — é o que faz o 2º check cinza aparecer na hora
    // do outro lado, sem refresh.
    function onNewMessage(message = {}) {
      if (!message.conversation_id) return;
      socket.emit('message_delivered_ack', { conversation_id: message.conversation_id });
    }

    // Comunidades: fui adicionado (por um Match ou aprovado) / alguém pediu
    // para entrar numa comunidade que eu administro.
    function onCommunityAdded(payload = {}) {
      if (payload.community_id == null) return;
      showToast({
        name: payload.name || 'Comunidade',
        message: 'Você agora faz parte desta comunidade.',
        path: rotaComunidade(payload.community_id),
      });
    }
    function onCommunityJoinRequest(payload = {}) {
      if (payload.community_id == null) return;
      showToast({
        name: payload.name || 'Comunidade',
        message: `${payload.user?.name || 'Alguém'} pediu para entrar.`,
        avatar: payload.user?.avatar || null,
        path: rotaComunidade(payload.community_id),
      });
    }

    // Curtida recebida (sem match ainda): atualiza o contador da barra lateral
    // e mostra o toast; o clique abre "Quem curtiu você".
    function onLikeReceived(payload = {}) {
      if (payload.count != null) setLikesCount(payload.count);
      else refreshLikesCount();
      const nome = payload.fromUser?.name || 'Alguém';
      showToast({
        name: payload.isSuper ? `${nome} te deu um Super Match! ★` : `${nome} curtiu seu perfil!`,
        message: payload.communityName ? `Pela comunidade ${payload.communityName} · clique para ver` : 'Clique para ver e dar Match de volta',
        avatar: payload.fromUser?.avatar || null,
        isMatch: true,
        path: '/likes',
      });
    }
    // Virou match: a pessoa sai de "Quem curtiu você".
    const onMatchCount = () => refreshLikesCount();

    socket.on('notification', onNotification);
    socket.on('new_like_received', onLikeReceived);
    socket.on('new_match', onMatchCount);
    socket.on('new_match', onNewMatch);
    socket.on('new_message', onNewMessage);
    socket.on('community_added', onCommunityAdded);
    socket.on('community_join_request', onCommunityJoinRequest);
    return () => {
      socket.off('notification', onNotification);
      socket.off('new_like_received', onLikeReceived);
      socket.off('new_match', onMatchCount);
      socket.off('new_match', onNewMatch);
      socket.off('new_message', onNewMessage);
      socket.off('community_added', onCommunityAdded);
      socket.off('community_join_request', onCommunityJoinRequest);
    };
  }, []);

  return null;
}

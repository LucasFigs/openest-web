import { useEffect, useState, useCallback, useRef, useSyncExternalStore } from 'react';
import socket from '../services/socket';
import api from '../services/api';

// Estado da conexão lido direto do socket. Antes vinha só do evento
// 'connect' registrado depois do perfil carregar: se o socket conectava
// antes disso, o aviso "Reconectando…" ficava preso no cabeçalho.
const assinarConexao = (avisar) => {
  socket.on('connect', avisar);
  socket.on('disconnect', avisar);
  return () => {
    socket.off('connect', avisar);
    socket.off('disconnect', avisar);
  };
};
const estaConectado = () => socket.connected;

export const useChat = (conversationId, loggedUserId) => {
  const [messages, setMessages] = useState([]);
  const isConnected = useSyncExternalStore(assinarConexao, estaConectado, () => false);

  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hasNext, setHasNext] = useState(true);
  const [isOtherUserTyping, setIsOtherUserTyping] = useState(false);

  const typingTimeoutRef = useRef(null);
  const loadingRef = useRef(false);
  const hasNextRef = useRef(true);

  const getHiddenMessages = useCallback(() => {
    if (!loggedUserId) return [];
    return JSON.parse(localStorage.getItem(`openest_hidden_msgs_${loggedUserId}`)) || [];
  }, [loggedUserId]);

  useEffect(() => {
    hasNextRef.current = hasNext;
  }, [hasNext]);

  const fetchMessages = useCallback(async (pageNumber) => {
    if (!conversationId || isNaN(conversationId) || !loggedUserId) return;
    if (loadingRef.current || (!hasNextRef.current && pageNumber > 1)) return;

    loadingRef.current = true;
    setLoading(true);

    try {
      const response = await api.get(`/${conversationId}/mensagens`, {
        params: { page: pageNumber, limit: 20 }
      });

      const { messages: newMessages, pagination } = response.data;

      const hiddenIds = getHiddenMessages();
      const visiveis = newMessages.filter(m => !hiddenIds.includes(m.id));
      const mensagensOrdenadas = visiveis.reverse();

      setMessages((prev) => (pageNumber === 1 ? mensagensOrdenadas : [...mensagensOrdenadas, ...prev]));
      setHasNext(pagination.hasNext);
    } catch (error) {
      console.error("Erro ao carregar histórico de mensagens:", error);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [conversationId, loggedUserId, getHiddenMessages]);

  const loadMore = () => {
    if (hasNextRef.current && !loadingRef.current) {
      const nextPage = page + 1;
      setPage(nextPage);
      fetchMessages(nextPage);
    }
  };

  const handleTyping = (userId) => {
    if (!conversationId || isNaN(conversationId)) return;
    socket.emit('typing_start', { conversation_id: conversationId, user_id: userId });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing_stop', { conversation_id: conversationId, user_id: userId });
    }, 3000);
  };

  useEffect(() => {
    if (!conversationId || isNaN(conversationId) || !loggedUserId) return;

    setMessages([]);
    setPage(1);
    setHasNext(true);
    hasNextRef.current = true;
    fetchMessages(1);
    socket.emit('join_conversation', conversationId);

    // Marca como lido só quando a aba está de fato visível — ter a conversa
    // aberta numa aba em segundo plano não é "ler". O servidor ainda aplica a
    // trava do Modo Discreto e pode parar em entregue.
    const abaAtiva = () =>
      typeof document === 'undefined' || document.visibilityState !== 'hidden';
    const marcarLido = () => {
      if (!abaAtiva()) return;
      socket.emit('mark_messages_read', { conversation_id: conversationId });
    };

    marcarLido();

    // Ao (re)conectar, o servidor esquece as salas: entra de novo na conversa.
    function onConnect() {
      // Reconectou: entra de novo na sala e ressincroniza o histórico, porque
      // o status pode ter mudado enquanto a conexão esteve caída.
      socket.emit('join_conversation', conversationId);
      fetchMessages(1);
      marcarLido();
    }
    function onNewMessage(message) {
      const hiddenIds = getHiddenMessages();
      if (hiddenIds.includes(message.id)) return;

      setMessages((prev) => {
        const jaExiste = prev.some(m => m.id === message.id || (m.content === message.content && m.sender_id === message.sender_id && m.id > Date.now() - 10000));
        if (jaExiste) return prev;
        return [...prev, message];
      });
      // Chegou mensagem do contato com a conversa aberta ⇒ já foi lida.
      // (O ACK de entrega é global e vive no NotificationListener.)
      if (String(message.sender_id) !== String(loggedUserId)) {
        marcarLido();
      }
    }

    // Foto de visualização única aberta (pelo contato ou por mim em outra
    // aba): vira "Aberta" na hora, para os dois lados.
    function onViewOnceOpened(payload) {
      if (String(payload?.conversation_id) !== String(conversationId)) return;
      setMessages((prev) => prev.map(m => (
        String(m.id) === String(payload.message_id) ? { ...m, is_opened: true } : m
      )));
    }

    // Checks de entrega/leitura das MINHAS mensagens, em tempo real.
    function onStatusUpdated(payload) {
      if (String(payload?.conversation_id) !== String(conversationId)) return;
      const ids = payload.message_ids ? payload.message_ids.map(String) : null;
      setMessages((prev) => prev.map((m) => {
        if (String(m.sender_id) !== String(loggedUserId)) return m;
        if (ids && !ids.includes(String(m.id))) return m;
        const rank = { sent: 0, delivered: 1, read: 2 };
        const atual = rank[m.status] != null ? rank[m.status] : 0;
        const novo = rank[payload.status] != null ? rank[payload.status] : 0;
        if (novo <= atual) return m; // nunca regride
        return { ...m, status: payload.status };
      }));
    }
    function onUserTyping({ is_typing }) { setIsOtherUserTyping(is_typing); }

    function onMessageDeleted(deletedMsgId) {
      setMessages((prev) => prev.map(m =>
        m.id === deletedMsgId
          ? { ...m, content: "🚫 Mensagem apagada", is_deleted: true }
          : m
      ));
    }

    // Convite respondido (por qualquer lado): aceito vira o card "Encontro
    // marcado" com os dados que a API guardou; recusado vira o aviso.
    // "cancelado" vem da tela Encontros: convite cancelado por quem convidou
    // ou encontro marcado que foi desmarcado ("Encontro cancelado") — o match
    // e a conversa continuam.
    function onInviteUpdated(data) {
      const alvo = String(data?.messageId ?? data?.eventId ?? '');
      setMessages(prev => prev.map(m => {
        if (String(m.id) !== alvo) return m;
        if (data.status === 'aceite') {
          return { ...m, content: data.content || '✅ Convite Aceite!', meeting: data.meeting || m.meeting || {} };
        }
        const padrao = data.status === 'cancelado' ? '❌ Convite Cancelado' : '❌ Convite Recusado';
        return { ...m, content: data.content || padrao, meeting: undefined };
      }));
    }

    // Voltou para a aba com a conversa aberta ⇒ leu.
    const onVisibility = () => marcarLido();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    socket.on('connect', onConnect);
    socket.on('new_message', onNewMessage);
    socket.on('user_typing', onUserTyping);
    socket.on('message_deleted', onMessageDeleted);
    socket.on('invite_updated', onInviteUpdated);
    socket.on('message_status_updated', onStatusUpdated);
    socket.on('message_view_once_opened', onViewOnceOpened);

    return () => {
      socket.off('connect', onConnect);
      socket.off('new_message', onNewMessage);
      socket.off('user_typing', onUserTyping);
      socket.off('message_deleted', onMessageDeleted);
      socket.off('invite_updated', onInviteUpdated);
      socket.off('message_status_updated', onStatusUpdated);
      socket.off('message_view_once_opened', onViewOnceOpened);

      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      socket.emit('leave_conversation', conversationId);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, [conversationId, loggedUserId, fetchMessages, getHiddenMessages]);

  // `reply` = resumo da mensagem citada ({ id, sender_id, sender_name, type,
  // content }, mesmo formato do `reply_to` da API) ou null.
  const sendMessage = async (content, senderId, reply = null) => {
    if (!conversationId || isNaN(conversationId)) return;

    socket.emit('typing_stop', { conversation_id: conversationId, user_id: senderId });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    const fakeId = Date.now();
    const tempMessage = {
      id: fakeId,
      conversation_id: conversationId,
      sender_id: senderId,
      content,
      reply_to_id: reply ? reply.id : null,
      reply_to: reply || undefined,
      createdAt: new Date().toISOString(),
      status: 'pending', // relógio, até a API confirmar
    };

    setMessages((prev) => [...prev, tempMessage]);

    try {
      const response = await api.post('/mensagens', {
        conversation_id: conversationId,
        content: content,
        reply_to_id: reply ? reply.id : null
      });

      // Confirmou no banco: vira `sent` (1 check) com o id definitivo.
      setMessages((prev) => prev.map(m => (
        m.id === fakeId
          ? {
            ...m,
            id: response.data.id,
            status: response.data.status || 'sent',
            // A citação confirmada pela API (com o nome do autor) substitui a local.
            reply_to: response.data.reply_to !== undefined ? response.data.reply_to : m.reply_to,
          }
          : m
      )));
    } catch (error) {
      console.error("Erro ao salvar a mensagem no banco:", error);
      setMessages((prev) => prev.map(m => (m.id === fakeId ? { ...m, status: 'failed' } : m)));
    }
  };

  // 🔥 NOVA FUNÇÃO PARA ENVIAR CONVITE COMO JSON INVISÍVEL
  const sendInvite = async (evento, senderId) => {
    if (!conversationId || isNaN(conversationId)) return;

    // Cria a string com a TAG secreta
    const invitePayload = `[CONVITE_EVENTO]${JSON.stringify(evento)}`;

    // Manda isso como se fosse uma mensagem de texto normal
    await sendMessage(invitePayload, senderId);
  };

  // `options` vem da pré-visualização: { caption, viewOnce, reply }.
  const sendImage = async (file, senderId, { caption = '', viewOnce = false, reply = null } = {}) => {
    if (!conversationId) return;

    const fakeId = Date.now();
    const localUrlPreview = URL.createObjectURL(file);
    const legenda = caption.trim();

    const tempMessage = {
      id: fakeId,
      conversation_id: conversationId,
      sender_id: senderId,
      // Visualização única: nem a bolha de quem envia mostra a foto.
      content: viewOnce ? null : localUrlPreview,
      caption: viewOnce ? null : legenda || null,
      is_view_once: !!viewOnce,
      is_opened: false,
      reply_to_id: reply ? reply.id : null,
      reply_to: reply || undefined,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };

    setMessages((prev) => [...prev, tempMessage]);

    const formData = new FormData();
    formData.append('image', file);
    formData.append('conversation_id', conversationId);
    if (legenda) formData.append('caption', legenda);
    if (viewOnce) formData.append('is_view_once', 'true');
    if (reply && reply.id != null) formData.append('reply_to_id', String(reply.id));

    try {
      // Sem Content-Type manual: o navegador monta o boundary do multipart.
      const response = await api.post('/mensagens/imagem', formData);
      setMessages((prev) => prev.map(m => (
        m.id === fakeId ? { ...m, ...response.data, status: response.data.status || 'sent' } : m
      )));
    } catch (error) {
      console.error("Erro ao fazer upload da imagem:", error);
      setMessages((prev) => prev.map(m => (m.id === fakeId ? { ...m, status: 'failed' } : m)));
    } finally {
      if (viewOnce) URL.revokeObjectURL(localUrlPreview);
    }
  };

  // Abre uma foto de visualização única: a URL vem UMA vez (ack do socket ou
  // PATCH de reserva). Depois disso a mensagem fica "Aberta" para sempre.
  const marcarAberta = (messageId) => {
    setMessages((prev) => prev.map(m => (String(m.id) === String(messageId) ? { ...m, is_opened: true } : m)));
  };

  const openViewOnce = async (message) => {
    if (!message?.is_view_once || message.is_opened) {
      const err = new Error('Esta foto já foi aberta.');
      err.code = 'already_opened';
      throw err;
    }
    let result;
    if (socket.connected) {
      result = await new Promise((resolve, reject) => {
        socket.timeout(8000).emit('mark_view_once_opened', { message_id: message.id }, (timeoutErr, ack) => {
          if (timeoutErr) return reject(new Error('Sem resposta do servidor.'));
          if (!ack?.ok) {
            const err = new Error(ack?.error || 'Não foi possível abrir a foto.');
            err.code = ack?.code || 'unknown';
            return reject(err);
          }
          return resolve(ack);
        });
      }).catch((err) => {
        if (err.code === 'already_opened') marcarAberta(message.id);
        throw err;
      });
    } else {
      try {
        const { data } = await api.patch(`/mensagens/${message.id}/open-view-once`);
        result = data;
      } catch (error) {
        const err = new Error(error?.response?.data?.error || 'Não foi possível abrir a foto.');
        err.code = error?.response?.data?.code || (error?.response?.status === 410 ? 'already_opened' : 'unknown');
        if (err.code === 'already_opened') marcarAberta(message.id);
        throw err;
      }
    }
    marcarAberta(message.id);
    return { url: result.url, caption: result.caption || null };
  };

  const deleteMessage = async (msgId) => {
    setMessages((prev) => prev.map(m => m.id === msgId ? { ...m, content: "🚫 Mensagem apagada", is_deleted: true } : m));
    try {
      await api.delete(`/mensagens/${msgId}`);
    } catch (error) {
      console.error("Erro ao deletar mensagem no banco", error);
    }
  };

  const hideMessageForMe = (msgId) => {
    if (!loggedUserId) return;
    const hiddenIds = getHiddenMessages();
    if (!hiddenIds.includes(msgId)) {
      hiddenIds.push(msgId);
      localStorage.setItem(`openest_hidden_msgs_${loggedUserId}`, JSON.stringify(hiddenIds));
    }
    setMessages((prev) => prev.filter(m => m.id !== msgId));
  };

  return { messages, isConnected, sendMessage, sendInvite, sendImage, openViewOnce, deleteMessage, hideMessageForMe, setMessages, loading, loadMore, hasNext, isOtherUserTyping, handleTyping };
};
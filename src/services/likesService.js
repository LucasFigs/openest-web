// Curtidas e perfil de outra pessoa (mesmo contrato do mobile):
//   POST /interactions           curtir/passar com origem (comunidade/Descobrir)
//   GET  /interactions/received  "Quem curtiu você"
//   GET  /users/:id              perfil completo + relationshipWithMe
// Guarda também o contador de curtidas recebidas (badge da barra lateral),
// atualizado pelo socket `new_like_received`.
import { useEffect, useState } from 'react';
import api from './api';

export const mensagemDeErro = (err, padrao = 'Não foi possível concluir agora.') =>
  err?.response?.data?.message || err?.response?.data?.error || padrao;

// O id da comunidade pode vir da URL como texto ("7"): a API recebe número.
const idDaComunidade = (id) => (id == null || id === '' ? null : Number.isFinite(Number(id)) ? Number(id) : id);

const likesService = {
  like: (targetUserId, { source = 'discovery', communityId = null } = {}) =>
    api.post('/interactions', { targetUserId, type: 'like', source, communityId: idDaComunidade(communityId) }).then((r) => r.data),
  pass: (targetUserId, { source = 'discovery', communityId = null } = {}) =>
    api.post('/interactions', { targetUserId, type: 'pass', source, communityId: idDaComunidade(communityId) }).then((r) => r.data),
  received: () => api.get('/interactions/received').then((r) => {
    const likes = Array.isArray(r.data?.likes) ? r.data.likes : [];
    setLikesCount(likes.length);
    return { count: likes.length, likes };
  }),
  profile: (userId) => api.get(`/users/${encodeURIComponent(userId)}`).then((r) => r.data),
};
export default likesService;

// Curtir com 1 clique e devolver a nova relação.
export async function enviarCurtida(userId, { communityId } = {}) {
  const r = await likesService.like(userId, communityId ? { source: 'community', communityId } : {});
  refreshLikesCount();
  return r?.matched
    ? { relationshipWithMe: 'matched', conversationId: r.conversationId ?? r.match?.conversationId ?? null }
    : { relationshipWithMe: 'liked_by_me', conversationId: null };
}

// Botão contextual conforme a relação comigo.
export function acaoDaRelacao(relacao) {
  switch (relacao) {
    case 'matched': return { key: 'chat', label: 'Abrir chat privado' };
    case 'liked_me': return { key: 'like_back', label: 'Curtir de volta (Dar Match)', destaque: true };
    case 'liked_by_me': return { key: 'sent', label: 'Curtida enviada', desativado: true };
    case 'self': return null;
    default: return { key: 'like', label: 'Curtir / Dar Match' };
  }
}

// ── Contador de curtidas recebidas ──────────────────────────────────────────
let contador = 0;
const ouvintes = new Set();

export const getLikesCount = () => contador;
export function setLikesCount(valor) {
  const novo = Math.max(0, Number(valor) || 0);
  if (novo === contador) return;
  contador = novo;
  ouvintes.forEach((fn) => fn(novo));
}
export function subscribeLikesCount(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}
export async function refreshLikesCount() {
  try {
    const { data } = await api.get('/interactions/received');
    setLikesCount(Array.isArray(data?.likes) ? data.likes.length : data?.count || 0);
  } catch {
    // offline ou sem sessão: mantém o último valor
  }
  return contador;
}

export function useLikesCount({ refresh = true } = {}) {
  const [count, setCount] = useState(getLikesCount);
  useEffect(() => {
    const off = subscribeLikesCount(setCount);
    if (refresh) refreshLikesCount();
    return off;
  }, [refresh]);
  return count;
}

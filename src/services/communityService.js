// Comunidades (API /api/communities). Sempre o mesmo formato de erro:
// a mensagem amigável da API (error.response.data.error) ou uma genérica.
import api from './api';
import socket from './socket';

export const CATEGORIES = ['Liberal', 'Casais', 'Não-Monogamia', 'Geral'];
export const PRIVACY_OPTIONS = [
  { value: 'open', label: 'Aberta', description: 'Qualquer pessoa entra' },
  { value: 'approval', label: 'Sob aprovação', description: 'Admins aprovam os pedidos' },
  { value: 'invite_only', label: 'Somente convite', description: 'Não aparece em Descobrir' },
];
export const privacyLabel = (value) => PRIVACY_OPTIONS.find((p) => p.value === value)?.label || 'Aberta';

export const mensagemDeErro = (err, padrao = 'Não foi possível concluir agora.') =>
  err?.response?.data?.error || padrao;

const base = (id) => `/communities/${encodeURIComponent(id)}`;

export const communityService = {
  list: (params = {}) => api.get('/communities', { params }).then((r) => r.data),
  myMatches: () => api.get('/communities/matches').then((r) => r.data.matches || []),
  create: (data) => api.post('/communities', data).then((r) => r.data),
  uploadAvatar: (file) => {
    const form = new FormData();
    form.append('image', file);
    return api.post('/communities/upload-avatar', form, { timeout: 30000 }).then((r) => r.data.url);
  },
  get: (id) => api.get(base(id)).then((r) => r.data),
  update: (id, data) => api.patch(base(id), data).then((r) => r.data),
  remove: (id) => api.delete(base(id)).then((r) => r.data),
  join: (id) => api.post(`${base(id)}/join`).then((r) => r.data),
  leave: (id) => api.post(`${base(id)}/leave`).then((r) => r.data),
  members: (id) => api.get(`${base(id)}/members`).then((r) => r.data.members || []),
  requests: (id) => api.get(`${base(id)}/requests`).then((r) => r.data.requests || []),
  approve: (id, userId) => api.post(`${base(id)}/requests/${userId}/approve`).then((r) => r.data),
  reject: (id, userId) => api.post(`${base(id)}/requests/${userId}/reject`).then((r) => r.data),
  eligibleMatches: (id) => api.get(`${base(id)}/eligible-matches`).then((r) => r.data),
  addMatches: (id, userIds) => api.post(`${base(id)}/members/from-matches`, { userIds }).then((r) => r.data),
  createGroup: (id, data) => api.post(`${base(id)}/groups`, data).then((r) => r.data),
  joinGroup: (id, groupId) => api.post(`${base(id)}/groups/${groupId}/join`).then((r) => r.data),
  leaveGroup: (id, groupId) => api.post(`${base(id)}/groups/${groupId}/leave`).then((r) => r.data),
  // Membros de um subgrupo (clique no nome do grupo, no chat): admins primeiro.
  groupMembers: (id, groupId) => api.get(`${base(id)}/groups/${groupId}/members`).then((r) => r.data),
  messages: (id, groupId, page = 1) =>
    api.get(`${base(id)}/groups/${groupId}/messages`, { params: { page, limit: 30 } }).then((r) => r.data),
  markRead: (id, groupId) => api.post(`${base(id)}/groups/${groupId}/read`).then((r) => r.data),
  sendImage: (id, groupId, file, { caption = '', viewOnce = false, replyToId = null } = {}) => {
    const form = new FormData();
    form.append('image', file);
    if (caption) form.append('caption', caption);
    form.append('is_view_once', viewOnce ? 'true' : 'false');
    if (replyToId != null) form.append('reply_to_id', String(replyToId));
    return api.post(`${base(id)}/groups/${groupId}/messages/image`, form, { timeout: 30000 }).then((r) => r.data);
  },
  openViewOnce: (id, messageId) =>
    api.patch(`${base(id)}/messages/${messageId}/open-view-once`).then((r) => r.data),
  events: (id) => api.get(`${base(id)}/events`).then((r) => r.data),
  createEvent: (id, data) => api.post(`${base(id)}/events`, data).then((r) => r.data),
  rsvp: (id, eventId, going) => api.post(`${base(id)}/events/${eventId}/rsvp`, { going }).then((r) => r.data),
  removeEvent: (id, eventId) => api.delete(`${base(id)}/events/${eventId}`).then((r) => r.data),

  // Texto: pelo socket quando conectado (tempo real, com confirmação); se o
  // socket estiver fora, pela API REST. O servidor aplica as mesmas regras.
  sendText: (id, groupId, content, replyToId = null) => {
    if (socket.connected) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Tempo esgotado ao enviar a mensagem.')), 10000);
        socket.emit('send_community_message', { group_id: Number(groupId), content, reply_to_id: replyToId }, (ack) => {
          clearTimeout(timer);
          if (ack?.ok) resolve(ack.message);
          else reject(Object.assign(new Error(ack?.error || 'Não foi possível enviar.'), { response: { status: ack?.status, data: { error: ack?.error } } }));
        });
      });
    }
    return api.post(`${base(id)}/groups/${groupId}/messages`, { content, reply_to_id: replyToId }).then((r) => r.data);
  },
};

export default communityService;

// Rotas das Comunidades num lugar só (mesmo padrão em inglês de /events,
// /discovery…):
//   /communities                         lista
//   /communities/:id                     hub
//   /communities/:id/groups/:groupId     chat do grupo
//   /communities/:id/events              eventos
// As URLs antigas (/comunidades/:id/grupos/:g, /comunidades/:id/eventos)
// continuam funcionando: viram as novas (ver traduzirRotaLegada).

export const SECAO_GRUPOS = 'groups';
export const SECAO_EVENTOS = 'events';

export const rotaComunidades = () => '/communities';
export const rotaComunidade = (id) => `/communities/${encodeURIComponent(id)}`;
export const rotaGrupo = (id, groupId) => `${rotaComunidade(id)}/${SECAO_GRUPOS}/${encodeURIComponent(groupId)}`;
export const rotaEventos = (id) => `${rotaComunidade(id)}/${SECAO_EVENTOS}`;

const SECOES_LEGADAS = { grupos: SECAO_GRUPOS, eventos: SECAO_EVENTOS };

// "/comunidades/5/grupos/12?x=1" → "/communities/5/groups/12?x=1"
export function traduzirRotaLegada(pathname = '', search = '') {
  const partes = String(pathname).split('/').filter(Boolean).slice(1); // sem "comunidades"
  const [id, secao, ...resto] = partes;
  const caminho = ['communities', id, secao ? SECOES_LEGADAS[secao] || secao : null, ...resto]
    .filter((p) => p != null && p !== '');
  return `/${caminho.join('/')}${search || ''}`;
}

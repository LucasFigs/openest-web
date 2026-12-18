// Interações sociais (web): perfil do membro com Stories + Curtir / Dar Match,
// "Quem curtiu você" (/likes) com badge na barra lateral, menu da mensagem do
// grupo (Ver perfil / Curtir) e quem confirmou presença nos eventos.
// Hermético: API simulada com cy.intercept. Só precisa do `npm run dev` (5173).

const APP = 'http://localhost:5173';
const ME = { id: 'u-me', name: 'Teste Tres', email: 'eu@exemplo.com' };
const BIA = { id: '0b0b0b0b-0000-4000-8000-000000000001', name: 'Bia Lima', avatar: null, relationship_status: 'individual', relationship_label: 'Individual' };
const REGIS = { id: '0c0c0c0c-0000-4000-8000-000000000002', name: 'Regis Lindão', avatar: null, relationship_label: 'Casal' };
const agora = new Date().toISOString();
const amanha = new Date(Date.now() + 86400000).toISOString();

const perfil = (extra = {}) => ({
  ...BIA, age: 29, bio: 'Amo praia', photos: [], location_label: 'Recife',
  commonCommunities: [{ id: 7, name: 'teste2' }], relationshipWithMe: 'none', conversationId: null, ...extra,
});
const hub = (extra = {}) => ({
  id: 7, name: 'teste2', description: '', avatar_url: null, category: 'Geral', privacy: 'open', member_count: 3, created_at: agora,
  membership: { role: 'admin', status: 'active' }, is_admin: true, can_add_members: true, pending_requests: 0,
  announcements: { id: 70, name: 'Avisos', is_announcement: true, is_default: true, joined: true, member_count: 3, unread: 0, last_message: null },
  groups: [{ id: 71, name: 'Geral', is_announcement: false, is_default: true, joined: true, member_count: 3, unread: 0, last_message: null }],
  other_groups: [],
  events: { next: null, upcoming_count: 0, past_count: 0 },
  ...extra,
});

function sessao(win) {
  win.localStorage.setItem('token', 'token-de-teste');
  win.localStorage.setItem('user', JSON.stringify(ME));
}

describe('Curtidas, perfil de membro e confirmados', () => {
  beforeEach(() => {
    cy.intercept('GET', '**/api/users/perfil', { ...ME, photos: [] });
    cy.intercept('GET', '**/api/interactions/received', { count: 0, likes: [] });
    cy.viewport(1280, 800);
  });

  it('participante clicável: perfil com Stories e Curtir / Dar Match (com aviso)', () => {
    cy.intercept('GET', '**/api/communities/7', hub());
    cy.intercept('GET', '**/api/communities/7/requests', { requests: [] });
    cy.intercept('GET', '**/api/communities/7/members', { members: [{ ...ME, role: 'admin' }, { ...BIA, role: 'member' }] });
    cy.intercept('GET', `**/api/users/${BIA.id}`, perfil());
    cy.intercept('POST', '**/api/interactions', { statusCode: 201, body: { matched: false, status: 'liked_by_me' } }).as('curtir');
    cy.visit(`${APP}/communities/7`, { onBeforeLoad: sessao });

    cy.get('.community-hero__members').click();
    cy.get('[data-testid=members-modal]').should('contain', 'Teste Tres (você)');
    cy.get('[data-testid=member-u-me]').should('not.exist'); // eu não sou clicável
    cy.get(`[data-testid=member-${BIA.id}]`).click();

    cy.get('[data-testid=member-profile-modal]')
      .should('contain', 'Bia Lima')
      .and('contain', '29')
      .and('contain', 'Individual')
      .and('contain', 'Comunidade em comum: teste2')
      .and('contain', 'Amo praia');
    cy.get('[data-testid=member-profile-action-like]').should('contain', 'Curtir / Dar Match').click();
    cy.wait('@curtir').its('request.body').should('deep.equal', { targetUserId: BIA.id, type: 'like', source: 'community', communityId: 7 });
    cy.get('[data-testid=member-profile-feedback]').should('contain', 'Curtida enviada! O usuário será notificado.');
    cy.get('[data-testid=member-profile-action-sent]').should('be.disabled').and('contain', 'Curtida enviada');

    // Esc fecha só o perfil; a lista de participantes continua aberta.
    cy.get('body').type('{esc}');
    cy.get('[data-testid=member-profile-modal]').should('not.exist');
    cy.get('[data-testid=members-modal]').should('be.visible');
  });

  it('quem me curtiu: "Curtir de volta" vira Match e abre o chat privado', () => {
    cy.intercept('GET', '**/api/communities/7', hub());
    cy.intercept('GET', '**/api/communities/7/requests', { requests: [] });
    cy.intercept('GET', '**/api/communities/7/members', { members: [{ ...BIA, role: 'member' }] });
    cy.intercept('GET', `**/api/users/${BIA.id}`, perfil({ relationshipWithMe: 'liked_me' }));
    cy.intercept('POST', '**/api/interactions', { statusCode: 201, body: { matched: true, status: 'matched', conversationId: 40, match: { id: 1, conversationId: 40 } } });
    cy.visit(`${APP}/communities/7`, { onBeforeLoad: sessao });

    cy.get('.community-hero__members').click();
    cy.get(`[data-testid=member-${BIA.id}]`).click();
    cy.get('[data-testid=member-profile-action-like_back]').should('contain', 'Curtir de volta (Dar Match)').click();
    // "É um Match!" por cima do perfil; "Depois" fecha só ele.
    cy.get('[data-testid=match-celebration]').should('contain', 'É um Match!');
    cy.get('[data-testid=match-later]').click();
    cy.get('[data-testid=match-celebration]').should('not.exist');
    cy.get('[data-testid=member-profile-feedback]').should('contain', 'É um Match com Bia Lima!');
    cy.get('[data-testid=member-profile-action-chat]').should('contain', 'Abrir chat privado').click();
    cy.location('pathname').should('eq', '/chat/40');
  });

  it('/likes: badge na barra lateral, selo da comunidade, Passar e Dar Match', () => {
    const likes = [
      { ...perfil(), source: 'community', communityId: 7, communityName: 'teste2', photos: ['a', 'b'] },
      { id: REGIS.id, name: 'Regis Lindão', age: 31, avatar: null, photos: [], source: 'discovery', communityId: null, communityName: null },
    ];
    cy.intercept('GET', '**/api/interactions/received', { count: 2, likes });
    cy.intercept('POST', '**/api/interactions', (req) => {
      req.reply(req.body.type === 'pass'
        ? { statusCode: 201, body: { matched: false, status: 'passed' } }
        : { statusCode: 201, body: { matched: true, status: 'matched', conversationId: 41 } });
    }).as('interagir');
    // O "Abrir chat" leva à conversa 41: ela também é simulada (sem isso o
    // pedido escapava para a API real do notebook pela reserva localhost:3000,
    // voltava 401 com o token de teste e a sessão — corretamente — caía).
    cy.intercept('GET', '**/api/conversas', [{
      id: 41, other_user_id: BIA.id, name: 'Bia Lima', avatar: null, img: null, timestamp: agora,
      lastMessage: null, last_message: null, unreadCount: 0,
      other_user: { ...BIA, photos: [], foto_url: null, age: 29, bio: null, gender: null, is_discreet: false, location: null, location_label: null },
    }]);
    cy.intercept('GET', '**/api/41/mensagens*', { messages: [], pagination: { total: 0, page: 1, limit: 20, hasNext: false } });
    // O badge da barra lateral era atualizado DENTRO do updater do setLikes
    // (durante a renderização de <Likes>): o React avisava no console.
    cy.visit(`${APP}/likes`, {
      onBeforeLoad: (win) => {
        sessao(win);
        cy.spy(win.console, 'error').as('consoleError');
      },
    });

    cy.get('[aria-label="Quem curtiu você"]').should('have.attr', 'aria-current', 'page').find('.app-sidebar__badge').should('contain', '2');
    cy.get('[data-testid=likes-page]').should('contain', '2 curtidas esperando resposta');
    cy.get(`[data-testid=like-community-${BIA.id}]`).should('contain', 'Curtiu em teste2');
    cy.get(`[data-testid=like-community-${REGIS.id}]`).should('not.exist');

    cy.get(`[data-testid=like-pass-${REGIS.id}]`).click();
    cy.wait('@interagir').its('request.body').should('deep.equal', { targetUserId: REGIS.id, type: 'pass', source: 'discovery', communityId: null });
    cy.get(`[data-testid=like-${REGIS.id}]`).should('not.exist');
    cy.get('[aria-label="Quem curtiu você"] .app-sidebar__badge').should('contain', '1');

    cy.get(`[data-testid=like-match-${BIA.id}]`).click();
    cy.wait('@interagir').its('request.body').should('deep.include', { targetUserId: BIA.id, type: 'like', source: 'community', communityId: 7 });
    cy.get('[data-testid=match-celebration]')
      .should('contain', 'É um Match!')
      .and('contain', 'Você e Bia Lima curtiram um ao outro. Agora vocês já podem conversar no privado.');
    cy.get('[data-testid=match-celebration-me]').should('be.visible');
    cy.get('[data-testid=match-celebration-other]').should('be.visible');
    cy.get('[data-testid=match-later]').should('contain', 'Depois');
    cy.get('[data-testid=match-open-chat]').should('contain', 'Abrir chat').click();
    cy.location('pathname').should('eq', '/chat/41');
    cy.get('@consoleError').then((spy) => {
      const avisos = spy.getCalls().map((c) => String(c.args[0])).filter((m) => /Cannot update a component/.test(m));
      expect(avisos, 'setState de outro componente durante a renderização').to.deep.equal([]);
    });
  });

  it('chat de grupo: o menu da mensagem tem Ver perfil e Curtir / Dar Match', () => {
    cy.intercept('GET', '**/api/communities/7', hub());
    cy.intercept('GET', '**/api/communities/7/groups/71/messages*', {
      group: { id: 71, community_id: 7, name: 'Geral', is_announcement: false }, can_send: true,
      pagination: { total: 1, page: 1, limit: 30, hasNext: false },
      messages: [{ id: 5, group_id: 71, type: 'text', content: 'Oi Regis', sender_id: BIA.id, sender: { id: BIA.id, name: 'Bia Lima', relationship_label: 'Individual' }, reply_to: null, created_at: agora }],
    });
    cy.intercept('POST', '**/api/communities/7/groups/71/read', { ok: true });
    cy.intercept('GET', `**/api/users/${BIA.id}`, perfil()).as('perfil');
    cy.intercept('POST', '**/api/interactions', { statusCode: 201, body: { matched: false, status: 'liked_by_me' } }).as('curtir');
    cy.visit(`${APP}/communities/7/groups/71`, { onBeforeLoad: sessao });

    cy.contains('.bubble', 'Oi Regis').find('.bubble__menu').click({ force: true });
    cy.wait('@perfil');
    cy.get('[data-testid=community-message-actions-reply]').should('exist');
    cy.get('[data-testid=community-message-actions-profile]').should('contain', 'Ver perfil');
    cy.get('[data-testid=community-message-actions-like]').should('contain', 'Curtir / Dar Match').click();
    cy.wait('@curtir').its('request.body').should('deep.include', { targetUserId: BIA.id, source: 'community', communityId: 7 });
    cy.contains('.chat-toast', 'Curtida enviada! Bia Lima será notificado(a).');

    cy.contains('.bubble', 'Oi Regis').find('.bubble__menu').click({ force: true });
    cy.get('[data-testid=community-message-actions-liked]').should('contain', 'Curtida enviada');
    cy.get('[data-testid=community-message-actions-profile]').click();
    cy.get('[data-testid=member-profile-modal]').should('contain', 'Bia Lima');
  });

  it('chat de grupo: clicar no nome do grupo abre "Membros do grupo"; membro → perfil com Stories e Curtir', () => {
    cy.intercept('GET', '**/api/communities/7', hub());
    cy.intercept('GET', '**/api/communities/7/groups/71/messages*', {
      group: { id: 71, community_id: 7, name: 'Geral', is_announcement: false, member_count: 3 }, can_send: true,
      pagination: { total: 0, page: 1, limit: 30, hasNext: false }, messages: [],
    });
    cy.intercept('POST', '**/api/communities/7/groups/71/read', { ok: true });
    cy.intercept('GET', '**/api/communities/7/groups/71/members', {
      community: { id: 7, name: 'teste2' },
      group: { id: 71, name: 'Geral', is_announcement: false, member_count: 3 },
      members: [
        { ...REGIS, role: 'admin', photos: [], partner: null },
        { ...BIA, role: 'member', photos: [], partner: null },
        { ...ME, role: 'member', avatar: null, relationship_label: 'Individual', photos: [], partner: null },
      ],
    }).as('membros');
    cy.intercept('GET', `**/api/users/${BIA.id}`, perfil());
    cy.intercept('POST', '**/api/interactions', { statusCode: 201, body: { matched: false, status: 'liked_by_me' } }).as('curtir');
    cy.visit(`${APP}/communities/7/groups/71`, { onBeforeLoad: sessao });

    // Nome + avatar do grupo são um botão (cursor de clique) com a legenda.
    cy.get('[data-testid=community-chat-title]')
      .should('contain', 'Geral')
      .and('have.css', 'cursor', 'pointer');
    cy.get('[data-testid=community-chat-subtitle]').should('have.text', '3 membros · Clique para ver membros');
    cy.get('[data-testid=community-chat-title]').click();
    cy.wait('@membros');
    cy.get('[data-testid=group-members-modal]')
      .should('contain', 'Membros do grupo')
      .and('contain', 'Geral · teste2')
      .and('contain', '3 membros')
      .and('contain', 'Admin')
      .and('contain', 'Casal')
      .and('contain', 'Teste Tres (você)');
    cy.get('[data-testid=member-u-me]').should('not.exist'); // eu não sou clicável

    cy.get(`[data-testid=member-${BIA.id}]`).click();
    cy.get('[data-testid=member-profile-modal]').should('contain', 'Bia Lima').and('contain', 'Individual');
    cy.get('[data-testid=member-profile-action-like]').should('contain', 'Curtir / Dar Match').click();
    cy.wait('@curtir').its('request.body').should('deep.equal', { targetUserId: BIA.id, type: 'like', source: 'community', communityId: 7 });

    // Esc fecha só o perfil; a lista de membros continua aberta.
    cy.get('body').type('{esc}');
    cy.get('[data-testid=member-profile-modal]').should('not.exist');
    cy.get('[data-testid=group-members-modal]').should('be.visible');
  });

  it('chat do Avisos: a legenda lembra que só admins enviam', () => {
    cy.intercept('GET', '**/api/communities/7', hub());
    cy.intercept('GET', '**/api/communities/7/groups/70/messages*', {
      group: { id: 70, community_id: 7, name: 'Avisos', is_announcement: true, member_count: 1 }, can_send: true,
      pagination: { total: 0, page: 1, limit: 30, hasNext: false }, messages: [],
    });
    cy.intercept('POST', '**/api/communities/7/groups/70/read', { ok: true });
    cy.visit(`${APP}/communities/7/groups/70`, { onBeforeLoad: sessao });
    cy.get('[data-testid=community-chat-subtitle]').should('have.text', 'Só admins enviam · 1 membro · Clique para ver membros');
  });

  it('Encontros: "Desistir" do encontro 1:1 marcado desmarca só o encontro — o match e a conversa continuam', () => {
    const daqui2dias = new Date(Date.now() + 2 * 86400000).toISOString();
    cy.intercept('GET', '**/api/events/meus-encontros*', [{
      id: 'sched-31', titulo: 'Café', data_encontro: daqui2dias, local: 'Centro', matchId: 40, matchName: 'Bia Lima',
      fotos: [], tipo: 'agendado', otherUserId: BIA.id, confirmation: 'confirmed', confirmedCount: 2,
      participants: [{ id: 'u-me', name: 'Teste Tres', is_me: true, status: 'confirmed' }, { id: BIA.id, name: 'Bia Lima', is_me: false, status: 'confirmed' }],
    }]);
    cy.intercept('DELETE', '**/api/events/cancelar/sched-31', { success: true, tipo: 'agendado', status: 'cancelado', conversation_id: 40 }).as('desmarcar');
    // Desfazer o match seria o bug: nenhuma dessas rotas pode ser chamada.
    cy.intercept('DELETE', '**/api/conversas/*/match', { statusCode: 500, body: {} }).as('desfazerMatch');
    cy.intercept('DELETE', '**/api/matches/**', { statusCode: 500, body: {} }).as('desfazerMatchAntigo');
    cy.visit(`${APP}/events`, { onBeforeLoad: sessao });

    cy.get('[aria-label="Encontro com Bia Lima"]').should('contain', 'Encontro 1:1').contains('button', 'Desistir').click();
    cy.get('[data-testid=confirm-dialog]')
      .should('contain', 'Desmarcar este encontro?')
      .and('contain', 'Deseja desmarcar este encontro? Vocês continuarão com o match e poderão conversar normalmente pelo chat.');
    cy.get('[data-testid=confirm-dialog-confirm]').should('contain', 'Desmarcar encontro').click();
    cy.wait('@desmarcar').its('request.body').should('deep.equal', { other_user_id: BIA.id });
    cy.get('[aria-label="Encontro com Bia Lima"]').should('not.exist');
    cy.contains('Encontro desmarcado. O match e a conversa continuam.');
    cy.get('@desfazerMatch.all').should('have.length', 0);
    cy.get('@desfazerMatchAntigo.all').should('have.length', 0);
  });

  it('Encontros: encontro já desmarcado pelo outro lado (404) sai da lista e avisa', () => {
    const daqui2dias = new Date(Date.now() + 2 * 86400000).toISOString();
    cy.intercept('GET', '**/api/events/meus-encontros*', [{
      id: 'sched-31', titulo: 'Café', data_encontro: daqui2dias, local: 'Centro', matchId: 40, matchName: 'Bia Lima',
      fotos: [], tipo: 'agendado', otherUserId: BIA.id, confirmation: 'confirmed', confirmedCount: 2,
    }]);
    cy.intercept('DELETE', '**/api/events/cancelar/sched-31', { statusCode: 404, body: { error: 'Este encontro já foi cancelado ou não existe mais.' } }).as('desmarcar');
    cy.visit(`${APP}/events`, { onBeforeLoad: sessao });

    cy.get('[aria-label="Encontro com Bia Lima"]').should('be.visible');
    cy.intercept('GET', '**/api/events/meus-encontros*', []).as('recarregar');
    cy.get('[aria-label="Encontro com Bia Lima"]').contains('button', 'Desistir').click();
    cy.get('[data-testid=confirm-dialog-confirm]').click();
    cy.wait('@desmarcar');
    cy.wait('@recarregar');
    cy.get('[aria-label="Encontro com Bia Lima"]').should('not.exist');
    cy.contains('Este encontro já tinha sido cancelado. O match e a conversa continuam.');
    cy.get('[data-testid=confirm-dialog]').should('not.exist');
  });

  it('eventos da comunidade e Encontros mostram quem vai (e quem confirmou no 1:1)', () => {
    const confirmados = [{ id: 'u-me', name: 'Teste Tres', avatar: null }, { ...REGIS }];
    cy.intercept('GET', '**/api/communities/7', hub());
    cy.intercept('GET', '**/api/communities/7/events', {
      upcoming: [{ id: 90, community_id: 7, title: 'eu e regis', event_date: amanha, going: true, going_count: 2, confirmedCount: 2, confirmedUsers: confirmados }],
      past: [],
    });
    cy.intercept('GET', `**/api/users/${REGIS.id}`, perfil({ id: REGIS.id, name: 'Regis Lindão' }));
    cy.visit(`${APP}/communities/7/events`, { onBeforeLoad: sessao });

    cy.get('[data-testid=event-going-90]').should('contain', 'Vão: Você e Regis Lindão').click();
    cy.get('[data-testid=who-is-going]').should('contain', 'eu e regis · 2 confirmados').and('contain', 'Teste Tres (você)').and('contain', 'Casal');
    cy.get(`[data-testid=going-${REGIS.id}]`).click();
    cy.get('[data-testid=member-profile-modal]').should('contain', 'Regis Lindão');

    cy.intercept('GET', '**/api/events/meus-encontros*', [
      { id: 'comm-90', titulo: 'eu e regis', data_encontro: amanha, local: 'Praia', matchId: null, matchName: 'teste2', fotos: [], tipo: 'comunidade', communityId: 7, otherUserId: null, confirmedCount: 2, confirmedUsers: confirmados },
      {
        id: 'match-1', titulo: 'Encontro com Bia', data_encontro: agora, local: 'A combinar via chat', matchId: 40, matchName: 'Bia Lima', fotos: [], tipo: 'match',
        otherUserId: BIA.id, confirmation: 'waiting_them', confirmedCount: 1,
        participants: [{ id: 'u-me', name: 'Teste Tres', is_me: true, status: 'confirmed' }, { id: BIA.id, name: 'Bia Lima', is_me: false, status: 'pending' }],
      },
    ]);
    cy.visit(`${APP}/events`, { onBeforeLoad: sessao });
    cy.get('[data-testid=event-going-comm-90]').should('contain', 'Vão: Você e Regis Lindão');
    cy.get('[data-testid=event-confirm-match-1]').should('contain', 'Aguardando resposta de Bia Lima').click();
    cy.get('[data-testid=who-is-going]').should('contain', 'Participantes').and('contain', 'Aguardando');
  });

  it('Encontros: só convites reais; subtítulo novo; convite pendente com data proposta', () => {
    const daqui2dias = new Date(Date.now() + 2 * 86400000).toISOString();
    cy.intercept('GET', '**/api/events/meus-encontros*', [{
      id: 'convite-12', titulo: 'Jantar', data_encontro: daqui2dias, local: 'Recife Antigo', matchId: 40, matchName: 'Bia Lima',
      fotos: [], tipo: 'convite', otherUserId: BIA.id, confirmation: 'waiting_them', confirmedCount: 1,
      participants: [{ id: 'u-me', name: 'Teste Tres', is_me: true, status: 'confirmed' }, { id: BIA.id, name: 'Bia Lima', is_me: false, status: 'pending' }],
    }]);
    cy.intercept('DELETE', '**/api/events/cancelar/convite-12', { success: true, tipo: 'convite', status: 'cancelado' }).as('cancelar');
    cy.visit(`${APP}/events`, { onBeforeLoad: sessao });

    cy.contains('Seus encontros e eventos confirmados');
    cy.contains('Matches e encontros marcados').should('not.exist');
    cy.get('[aria-label="Encontro com Bia Lima"]')
      .should('contain', 'Convite enviado')
      .and('contain', 'Recife Antigo')
      .and('not.contain', 'Data a combinar')
      .and('contain', 'Aguardando resposta de Bia Lima');
    // Confirmação no tema do app (não mais o window.confirm do navegador).
    cy.contains('button', 'Cancelar convite').click();
    cy.get('[data-testid=confirm-dialog]').should('contain', 'O match e a conversa continuam.');
    cy.get('[data-testid=confirm-dialog-confirm]').click();
    cy.wait('@cancelar');
    cy.get('[aria-label="Encontro com Bia Lima"]').should('not.exist');
  });
});

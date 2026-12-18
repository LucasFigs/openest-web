// Auditoria de segurança/estabilidade (web), ponta a ponta:
//   • primeiro uso com o banco limpo: TODAS as telas abrem com listas vazias
//     (photos [], partner null, communities [], events [], messages []);
//   • itens com listas internas vazias e campos nulos que a API devolve de
//     verdade (convite sem data, perfil sem fotos, idade nula, hub vazio);
//   • sessão expirada (401) → login limpo com aviso, sem loading infinito;
//   • conta banida (401 account_banned) → login com o aviso de banimento;
//   • senha errada (401) e excesso de tentativas (429) NÃO derrubam a sessão
//     nem aparecem como "senha incorreta".
// Qualquer exceção não tratada na página (tela branca) reprova o teste.
// Hermético: API simulada com cy.intercept. Só precisa do `npm run dev` (5173).

const APP = 'http://localhost:5173';
const ME = { id: 'u-me', name: 'Primeiro Uso', email: 'novo@exemplo.com' };
const amanha = new Date(Date.now() + 86400000).toISOString();
const agora = new Date().toISOString();

function sessao(win, token = 'token-de-teste', user = ME) {
  win.localStorage.setItem('token', token);
  win.localStorage.setItem('user', JSON.stringify(user));
}

// Conta recém-criada: nada em lugar nenhum.
function apiVazia() {
  cy.intercept('GET', '**/api/users/perfil', {
    ...ME, photos: [], foto_url: null, bio: null, birth_date: null, gender: null,
    status_relacionamento: null, cityNeighborhood: null, modo_discreto: false, verificado: false,
  });
  cy.intercept('GET', '**/api/users/buscar*', {
    total_resultados: 0, total_paginas: 0, pagina_atual: 1, hasMore: false, fallback_aplicado: true, perfis: [],
  });
  cy.intercept('GET', '**/api/conversas', []);
  cy.intercept('GET', '**/api/interactions/received', { count: 0, superCount: 0, likes: [] });
  cy.intercept('GET', '**/api/interactions/super-like-quota', { limit: 2, used: 0, remaining: 2, nextResetAt: null });
  cy.intercept('GET', '**/api/events/meus-encontros*', []);
  cy.intercept('GET', '**/api/communities', { mine: [], pending: [], discover: [], categories: ['Geral'] });
  cy.intercept('GET', '**/api/communities?*', { mine: [], pending: [], discover: [], categories: ['Geral'] });
  cy.intercept('GET', '**/api/communities/matches', { matches: [] });
}

describe('Primeiro uso e sessão — web', () => {
  beforeEach(() => {
    cy.viewport(1280, 820);
  });

  it('conta nova: Descobrir, Conversas, Encontros, Comunidades, Curtidas, Perfil e Ajustes abrem vazios, sem erro', () => {
    apiVazia();
    const telas = [
      ['/discovery', 'Você viu todo mundo por aqui'],
      ['/chat', 'ainda não tem conversas'],
      ['/events', 'Encontros'],
      ['/communities', 'ainda não participa de nenhuma comunidade'],
      ['/likes', 'Ninguém novo por aqui ainda'],
      ['/edit-profile', 'Sem fotos'],
      ['/settings', 'Alterar senha'],
    ];
    for (const [rota, texto] of telas) {
      cy.visit(`${APP}${rota}`, { onBeforeLoad: (win) => sessao(win) });
      cy.contains(texto, { timeout: 10000 }).should('be.visible');
      cy.location('pathname').should('eq', rota);
    }
    // Pilha vazia: sem botões de passar/curtir/★.
    cy.visit(`${APP}/discovery`, { onBeforeLoad: (win) => sessao(win) });
    cy.contains('Você viu todo mundo por aqui').should('be.visible');
    cy.get('[data-testid=discovery-actions]').should('not.exist');
  });

  it('itens com listas internas vazias e campos nulos reais não quebram nenhuma tela', () => {
    apiVazia();
    const semFotos = { photos: [], foto_url: null, avatar: null, bio: null, age: null, partner: null, location: null };
    cy.intercept('GET', '**/api/users/buscar*', {
      total_resultados: 1, total_paginas: 1, pagina_atual: 1, hasMore: false, fallback_aplicado: false,
      perfis: [{ id: 'u5', name: 'Caio', idade: null, photos: [], foto_url: null, bio: null, status_relacionamento: null, verificado: false }],
    });
    cy.intercept('GET', '**/api/conversas', [{
      id: 7, other_user_id: 'u2', name: 'Bia', avatar: null, img: null, timestamp: null,
      lastMessage: null, last_message: null, unreadCount: 0,
      other_user: { id: 'u2', name: 'Bia', relationship_status: null, relationship_label: null, gender: null, is_discreet: false, location_label: null, ...semFotos },
    }]);
    cy.intercept('GET', '**/api/7/mensagens*', { messages: [], pagination: { total: 0, page: 1, limit: 20, hasNext: false } });
    cy.intercept('GET', '**/api/interactions/received', {
      count: 1, superCount: 0,
      likes: [{ id: 'u3', name: 'Duda', relationship_status: null, relationship_label: null, source: 'discovery', communityId: null, communityName: null, liked_at: agora, is_super: false, ...semFotos }],
    });
    cy.intercept('GET', '**/api/events/meus-encontros*', [
      {
        id: 'comm-9', titulo: 'Trilha', data_encontro: amanha, local: 'A combinar', matchId: null, matchName: 'Trilhas SP',
        fotos: [], bio: '', nota: '', tipo: 'comunidade', communityId: 5, otherUserId: null, confirmedUsers: [], confirmedCount: 0,
      },
      {
        id: 'convite-3', titulo: 'Encontro com Bia', data_encontro: null, local: 'A combinar', matchId: 7, matchName: 'Bia',
        fotos: [], bio: '', nota: '', tipo: 'convite', otherUserId: 'u2', confirmation: 'waiting_me',
        otherUser: { id: 'u2', name: 'Bia', avatar: null },
        participants: [
          { id: ME.id, name: ME.name, avatar: null, is_me: true, status: 'pending' },
          { id: 'u2', name: 'Bia', avatar: null, is_me: false, status: 'confirmed' },
        ],
        confirmedUsers: [{ id: 'u2', name: 'Bia', avatar: null }], confirmedCount: 1,
      },
    ]);
    const hub = {
      id: 5, name: 'Trilhas SP', description: null, avatar_url: null, category: 'Geral', privacy: 'open', created_at: agora,
      creator_id: ME.id, member_count: 1, membership: { role: 'admin', status: 'active' }, is_admin: true, can_add_members: true,
      pending_requests: 0, announcements: null, groups: [], other_groups: [], events: { next: null, upcoming_count: 0, past_count: 0 },
    };
    cy.intercept('GET', '**/api/communities', {
      mine: [{ id: 5, name: 'Trilhas SP', description: null, avatar_url: null, category: 'Geral', privacy: 'open', member_count: 1, role: 'admin', unread: 0, last_message: null, last_activity_at: agora }],
      pending: [], discover: [], categories: ['Geral'],
    });
    cy.intercept('GET', '**/api/communities/5', hub);
    cy.intercept('GET', '**/api/communities/5/members', { members: [] });
    cy.intercept('GET', '**/api/communities/5/events', { upcoming: [], past: [] });
    cy.intercept('GET', '**/api/communities/5/groups', { groups: [] });
    cy.intercept('GET', '**/api/communities/5/eligible-matches', { can_add: true, matches: [] });

    cy.visit(`${APP}/discovery`, { onBeforeLoad: (win) => sessao(win) });
    cy.contains('Caio').should('be.visible');
    cy.get('[data-testid=discovery-actions]').should('exist');

    cy.visit(`${APP}/chat/7`, { onBeforeLoad: (win) => sessao(win) });
    cy.contains('Nenhuma mensagem ainda').should('be.visible');

    cy.visit(`${APP}/likes`, { onBeforeLoad: (win) => sessao(win) });
    cy.contains('Duda').should('be.visible');

    cy.visit(`${APP}/events`, { onBeforeLoad: (win) => sessao(win) });
    cy.contains('Trilha').should('be.visible');

    cy.visit(`${APP}/communities/5`, { onBeforeLoad: (win) => sessao(win) });
    cy.contains('Trilhas SP').should('be.visible');
    cy.contains('Nenhum evento agendado').should('be.visible');
  });

  it('sessão expirada (401): volta para o login com aviso e limpa o token — sem loading infinito', () => {
    const vencido = { statusCode: 401, body: { error: 'Token inválido ou expirado' } };
    for (const rota of ['**/api/users/perfil', '**/api/users/buscar*', '**/api/conversas', '**/api/interactions/received', '**/api/interactions/super-like-quota']) {
      cy.intercept('GET', rota, vencido);
    }
    cy.visit(`${APP}/discovery`, { onBeforeLoad: (win) => sessao(win, 'token-vencido') });
    cy.location('pathname', { timeout: 10000 }).should('eq', '/login');
    cy.get('.login-error').should('contain', 'Sua sessão expirou');
    cy.window().then((win) => {
      expect(win.localStorage.getItem('token')).to.equal(null);
      expect(win.localStorage.getItem('user')).to.equal(null);
    });
    // O aviso aparece uma vez só (some ao recarregar o login).
    cy.reload();
    cy.get('.login-error').should('not.exist');
  });

  it('conta banida (401 account_banned): login abre com o aviso de banimento', () => {
    const banida = { statusCode: 401, body: { error: 'Sua conta foi banida por violação das nossas diretrizes.', code: 'account_banned' } };
    for (const rota of ['**/api/users/perfil', '**/api/users/buscar*', '**/api/conversas', '**/api/interactions/received', '**/api/interactions/super-like-quota']) {
      cy.intercept('GET', rota, banida);
    }
    cy.visit(`${APP}/discovery`, { onBeforeLoad: (win) => sessao(win, 'token-de-banida') });
    cy.location('pathname', { timeout: 10000 }).should('eq', '/login');
    cy.get('.login-error').should('contain', 'Sua conta foi banida');
  });

  it('login: senha errada (401) e excesso de tentativas (429) mostram a mensagem certa, sem recarregar', () => {
    cy.intercept('POST', '**/api/users/login', { statusCode: 401, body: { message: 'E-mail ou senha incorretos.' } }).as('login');
    cy.visit(`${APP}/login`);
    cy.get('#login-email').type('novo@exemplo.com');
    cy.get('input[type=password]').type('errada');
    cy.get('form').submit();
    cy.wait('@login');
    cy.get('.login-error').should('contain', 'E-mail ou senha incorretos');
    cy.location('pathname').should('eq', '/login');

    cy.intercept('POST', '**/api/users/login', {
      statusCode: 429, body: { message: 'Muitas tentativas de login. Aguarde 15 minutos e tente de novo.' },
    }).as('bloqueado');
    cy.get('form').submit();
    cy.wait('@bloqueado');
    cy.get('.login-error').should('contain', 'Muitas tentativas de login');
  });

  it('admin offline de demonstração não é deslogado pelos 401 (o painel usa dados de exemplo)', () => {
    cy.intercept('GET', '**/api/**', { statusCode: 401, body: { error: 'Token inválido ou expirado' } });
    const admin = { id: 999, name: 'Eduardo Admin', email: 'admin@openest.com', role: 'admin' };
    cy.visit(`${APP}/admin`, { onBeforeLoad: (win) => sessao(win, 'fake-jwt-token-admin', admin) });
    cy.wait(1500);
    cy.location('pathname').should('eq', '/admin');
  });
});

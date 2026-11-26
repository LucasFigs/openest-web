// Comunidades (web): criar com Matches, hub estilo WhatsApp, "+ Adicionar
// Matches" e o canal de Avisos só leitura para quem não é admin.
// Hermético: API simulada com cy.intercept, sessão aberta pelo localStorage.
// Só precisa do front rodando (npm run dev, porta 5173).

const APP = 'http://localhost:5173';
const ME = { id: 'u-me', name: 'Ariel Teste', email: 'eu@exemplo.com' };
const BIA = { id: '0b0b0b0b-0000-4000-8000-000000000001', name: 'Bia Lima', avatar: null, relationship_status: 'individual', relationship_label: 'Individual', gender: 'Mulher' };
const CAIO = { id: '0c0c0c0c-0000-4000-8000-000000000002', name: 'Caio Reis', avatar: null, relationship_status: 'casal', relationship_label: 'Casal', gender: null };

const agora = new Date().toISOString();
const hub = (extra = {}) => ({
  id: 7, name: 'Casais Liberais', description: 'Encontros e conversas', avatar_url: null,
  category: 'Casais', privacy: 'approval', member_count: 2, created_at: agora,
  membership: { role: 'admin', status: 'active' }, is_admin: true, can_add_members: true, pending_requests: 0,
  announcements: {
    id: 70, name: 'Avisos', is_announcement: true, is_default: true, joined: true, member_count: 2, unread: 0,
    last_message: { id: 1, type: 'system', text: 'Bia Lima agora faz parte da comunidade', created_at: agora },
  },
  groups: [{ id: 71, name: 'Geral', is_announcement: false, is_default: true, joined: true, member_count: 2, unread: 1, last_message: { id: 2, type: 'text', text: 'Oi!', sender_name: 'Bia Lima', is_mine: false, created_at: agora } }],
  other_groups: [],
  events: { next: null, upcoming_count: 0, past_count: 0 },
  ...extra,
});

function sessao(win) {
  win.localStorage.setItem('token', 'token-de-teste');
  win.localStorage.setItem('user', JSON.stringify(ME));
}

describe('Comunidades', () => {
  beforeEach(() => {
    cy.intercept('GET', '**/api/users/perfil', { ...ME, photos: [] });
    cy.viewport(1280, 720);
  });

  it('cria a comunidade já adicionando Matches e abre o hub', () => {
    cy.intercept('GET', '**/api/communities?*', { mine: [], pending: [], discover: [], categories: [] });
    cy.intercept('GET', '**/api/communities', { mine: [], pending: [], discover: [], categories: [] });
    cy.intercept('GET', '**/api/communities/matches', { matches: [BIA, CAIO] });
    cy.intercept('POST', '**/api/communities', { statusCode: 201, body: hub() }).as('criar');
    cy.intercept('GET', '**/api/communities/7', hub());
    cy.visit(`${APP}/comunidades`, { onBeforeLoad: sessao });

    cy.get('[aria-label="Comunidades"]').should('have.attr', 'aria-current', 'page');
    cy.get('[data-testid=new-community]').click();
    cy.get('#community-name').type('Casais Liberais');
    cy.contains('[data-testid=create-community-modal] button', 'Casais').click();
    cy.contains('[data-testid=create-community-modal] button', 'Sob aprovação').click();
    cy.get(`[data-testid=match-option-${BIA.id}]`).click();
    cy.get('[data-testid=create-community-submit]').should('contain', 'Criar e adicionar 1').click();
    cy.wait('@criar').its('request.body').should('deep.include', {
      name: 'Casais Liberais', category: 'Casais', privacy: 'approval', initialMemberIds: [BIA.id],
    });
    cy.location('pathname').should('eq', '/comunidades/7');
    cy.get('[data-testid=community-hub]')
      .should('contain', 'Casais Liberais')
      .and('contain', '2 participantes')
      .and('contain', 'Grupos dos quais você participa');
    cy.get('[data-testid=community-announcements-row]').should('contain', 'Bia Lima agora faz parte da comunidade');
    cy.get('[data-testid=community-events-row]').should('contain', 'Nenhum evento agendado');
  });

  it('“+ Adicionar Matches” envia só quem foi marcado', () => {
    cy.intercept('GET', '**/api/communities/7', hub());
    cy.intercept('GET', '**/api/communities/7/eligible-matches', { can_add: true, matches: [CAIO] });
    cy.intercept('POST', '**/api/communities/7/members/from-matches', { added: [CAIO], already_members: [], member_count: 3 }).as('adicionar');
    cy.visit(`${APP}/comunidades/7`, { onBeforeLoad: sessao });

    cy.get('[data-testid=add-matches]').click();
    cy.get(`[data-testid=match-option-${CAIO.id}]`).should('contain', 'Caio Reis').and('contain', 'Casal').click();
    cy.get('[data-testid=add-matches-submit]').click();
    cy.wait('@adicionar').its('request.body').should('deep.equal', { userIds: [CAIO.id] });
    cy.contains('.chat-toast', '1 pessoa adicionada à comunidade.');
  });

  it('membro comum: Avisos só leitura, sem botões de admin', () => {
    cy.intercept('GET', '**/api/communities/7', hub({ membership: { role: 'member', status: 'active' }, is_admin: false, can_add_members: false }));
    cy.intercept('GET', '**/api/communities/7/groups/70/messages*', {
      group: { id: 70, community_id: 7, name: 'Avisos', is_announcement: true },
      can_send: false,
      pagination: { total: 2, page: 1, limit: 30, hasNext: false },
      messages: [
        { id: 2, group_id: 70, type: 'text', content: 'Leiam as regras', sender_id: 'u-admin', sender: { id: 'u-admin', name: 'Ana Souza', relationship_label: 'Casal' }, reply_to: null, created_at: agora },
        { id: 1, group_id: 70, type: 'system', content: 'Ana Souza criou a comunidade', sender_id: null, sender: null, reply_to: null, created_at: agora },
      ],
    });
    cy.intercept('POST', '**/api/communities/7/groups/70/read', { ok: true });
    cy.visit(`${APP}/comunidades/7/grupos/70`, { onBeforeLoad: sessao });

    cy.get('[data-testid=announcement-readonly]').should('contain', 'Apenas administradores podem enviar mensagens neste canal');
    cy.get('.composer').should('not.exist');
    cy.get('[data-testid=community-messages]').should('contain', 'Ana Souza criou a comunidade').and('contain', 'Leiam as regras');
    cy.get('.bubble__sender').should('contain', 'Ana Souza').and('contain', 'Casal');
    cy.get('[data-testid=add-group]').should('not.exist');
    cy.get('[data-testid=add-matches]').should('not.exist');
  });
});

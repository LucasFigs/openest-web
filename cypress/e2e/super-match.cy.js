// Super Match (★) no web + foto do usuário logado no "É um Match!".
//   • ★ com contador 2/2 → 1/2, POST /interactions com isSuper;
//   • sem cota: aviso no tema com o tempo de recarga, nada é enviado;
//   • Super Match que vira Match → tag "★ Super Match" no modal;
//   • pilha vazia: a barra ✕ ★ ♥ some;
//   • /likes: ★ no topo com borda âmbar e selo;
//   • a foto do Cloudinary do usuário logado (sincronizada pelo AuthContext)
//     aparece no modal, não as iniciais.
// Hermético: API simulada com cy.intercept. Só precisa do `npm run dev` (5173).

const APP = 'http://localhost:5173';
// Sessão antiga: o login devolvia só { id, name, email } — sem foto.
const ME = { id: 'u-regis', name: 'Regis Lindão', email: 'regis@exemplo.com' };
const FOTO_REGIS = 'https://res.cloudinary.com/openest-teste/image/upload/regis.jpg';
const FOTO_LOCAL = `${APP}/src/assets/hero.png`;
const PERFIS = [
  { id: 'p1', name: 'Marina', birth_date: '1996-05-01', foto_url: FOTO_LOCAL, photos: [FOTO_LOCAL] },
  { id: 'p2', name: 'Lucas', birth_date: '1994-02-10', foto_url: FOTO_LOCAL, photos: [FOTO_LOCAL] },
];

function sessao(win) {
  win.localStorage.setItem('token', 'token-de-teste');
  win.localStorage.setItem('user', JSON.stringify(ME));
}

describe('Super Match (★) e foto no "É um Match!"', () => {
  beforeEach(() => {
    cy.viewport(1280, 820);
    // O AuthContext completa a sessão com as fotos do perfil.
    cy.intercept('GET', '**/api/users/perfil', { ...ME, foto_url: FOTO_REGIS, photos: [FOTO_REGIS], modo_discreto: false });
    cy.intercept('GET', 'https://res.cloudinary.com/**', { fixture: 'teste.jpg' }).as('cloudinary');
    cy.intercept('GET', '**/api/interactions/received', { count: 0, likes: [] });
    cy.intercept('GET', '**/api/conversas', []);
    cy.intercept('GET', '**/api/users/buscar*', { perfis: PERFIS, hasMore: false });
  });

  it('★ envia o Super Match, avisa e o contador desce (2/2 → 1/2)', () => {
    cy.intercept('GET', '**/api/interactions/super-like-quota', { limit: 2, used: 0, remaining: 2, nextResetAt: null });
    cy.intercept('POST', '**/api/interactions', {
      statusCode: 201, body: { matched: false, status: 'liked_by_me', isSuper: true, superQuota: { limit: 2, used: 1, remaining: 1, nextResetAt: null } },
    }).as('super');
    cy.visit(`${APP}/discovery`, { onBeforeLoad: sessao });
    cy.contains('.info-box h2', 'Marina').should('be.visible');
    cy.get('[data-testid=super-quota-badge]').should('have.text', '2/2');

    cy.get('[data-testid=btn-superlike]').click();
    cy.wait('@super').its('request.body').should('include', { targetUserId: 'p1', isSuper: true });
    cy.get('[data-testid=feedback-sucesso]').should('contain', 'Super Match enviado! ★');
    cy.get('[data-testid=super-quota-badge]').should('have.text', '1/2');
    cy.contains('.info-box h2', 'Lucas').should('be.visible');
  });

  it('sem cota: aviso no tema com o tempo de recarga e nada é enviado', () => {
    const daqui = new Date(Date.now() + (3 * 60 + 20) * 60000).toISOString();
    cy.intercept('GET', '**/api/interactions/super-like-quota', { limit: 2, used: 2, remaining: 0, nextResetAt: daqui });
    cy.intercept('POST', '**/api/interactions', cy.spy().as('post'));
    cy.visit(`${APP}/discovery`, { onBeforeLoad: sessao });
    cy.get('[data-testid=super-quota-badge]').should('have.text', '0/2');
    cy.get('[data-testid=btn-superlike]').click();
    cy.get('[data-testid=feedback-info]')
      .invoke('text')
      .should('match', /Você já usou seus 2 Super Matches de hoje\. Próximo disponível em 3h (19|20)min\./);
    cy.get('@post').should('not.have.been.called');
    cy.contains('.info-box h2', 'Marina').should('be.visible');
  });

  it('Super Match que vira Match: tag ★ e a foto do Cloudinary do usuário logado no modal', () => {
    cy.intercept('GET', '**/api/interactions/super-like-quota', { limit: 2, used: 0, remaining: 2, nextResetAt: null });
    cy.intercept('POST', '**/api/interactions', {
      statusCode: 201, body: { matched: true, conversationId: 77, isSuperMatch: true, match: { conversationId: 77, isSuperMatch: true }, isSuper: true, superQuota: { limit: 2, used: 1, remaining: 1, nextResetAt: null } },
    });
    cy.visit(`${APP}/discovery`, { onBeforeLoad: sessao });
    cy.contains('.info-box h2', 'Marina').should('be.visible');
    cy.get('[data-testid=btn-superlike]').click();

    cy.get('[data-testid=match-celebration-super]').should('contain', 'Super Match');
    cy.get('[data-testid=match-celebration-me] img').should('have.attr', 'src', FOTO_REGIS)
      .and(($img) => expect($img[0].naturalWidth, 'a foto carregou').to.be.greaterThan(0));
    cy.get('[data-testid=match-celebration-me]').should('not.contain', 'RL');
    cy.get('[data-testid=match-celebration-me] img').should('have.css', 'object-fit', 'cover');
  });

  it('pilha vazia: a barra ✕ ★ ♥ some', () => {
    cy.intercept('GET', '**/api/users/buscar*', { perfis: [], hasMore: false });
    cy.intercept('GET', '**/api/interactions/super-like-quota', { limit: 2, used: 0, remaining: 2, nextResetAt: null });
    cy.visit(`${APP}/discovery`, { onBeforeLoad: sessao });
    cy.get('.end-state').should('be.visible');
    cy.get('[data-testid=discovery-actions]').should('not.exist');
    cy.get('[data-testid=btn-superlike]').should('not.exist');
  });

  it('/likes: ★ fixo no topo, com borda âmbar e selo "Super Match"', () => {
    cy.intercept('GET', '**/api/interactions/received', {
      count: 2,
      likes: [
        { id: 'comum', name: 'Comum', age: 30, avatar: null, photos: [], is_super: false },
        { id: 'estrela', name: 'Estrela', age: 27, avatar: null, photos: [], is_super: true },
      ],
    });
    cy.visit(`${APP}/likes`, { onBeforeLoad: sessao });
    cy.get('.like-card').first().should('have.attr', 'data-testid', 'like-estrela').and('have.class', 'is-super');
    cy.get('[data-testid=like-super-estrela]').should('contain', 'Super Match');
    cy.get('[data-testid=like-super-comum]').should('not.exist');
    cy.get('[data-testid=like-estrela]').should('have.css', 'border-top-color', 'rgb(245, 158, 11)');
  });
});

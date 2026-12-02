// Chat: painel de perfil (3ª coluna estilo Tinder Web) com fotos em Stories.
// Hermético: API simulada com cy.intercept, sessão aberta pelo localStorage.
// Só precisa do front rodando (npm run dev, porta 5173).

const APP = 'http://localhost:5173';
const ME = { id: 'u-me', name: 'Ariel Teste', email: 'eu@exemplo.com' };
const FOTOS = ['a1', 'a2', 'a3'].map((n) => `https://fotos.exemplo.test/${n}.svg`);
const CORES = { a1: ['#7c3aed', '#db2777'], a2: ['#0ea5e9', '#22c55e'], a3: ['#f59e0b', '#ef4444'] };
const S = '[data-testid=profile-stories]';
const PONTEIRO = { eventConstructor: 'PointerEvent', button: 0, pointerType: 'mouse', isPrimary: true };

const ANA = {
  id: 'u-ana', name: 'Ana Clara', age: 30, bio: 'Trilhas, café forte e cinema de rua.\nSempre topo um bom papo.',
  relationship_status: 'casal', relationship_label: 'Casal', gender: 'Mulher',
  photos: FOTOS, foto_url: FOTOS[0], is_discreet: false,
  location: 'Recife · Boa Viagem', location_label: 'Recife · Boa Viagem',
};
const CAIO = {
  id: 'u-caio', name: 'Caio Lima', age: 27, bio: null, relationship_status: 'individual',
  relationship_label: 'Individual', gender: null, photos: [], foto_url: null, is_discreet: true,
  location: null, location_label: 'Localização oculta · Perto de você',
};

const conversa = (id, outro) => ({
  id, other_user_id: outro.id, name: outro.name, avatar: outro.foto_url, img: outro.foto_url,
  timestamp: '2026-11-25T12:00:00.000Z', lastMessage: null, last_message: null, unreadCount: 0,
  other_user: outro,
});

const svg = (rotulo, [c1, c2]) => `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<rect width="600" height="800" fill="url(#g)"/><text x="300" y="420" font-family="sans-serif" font-size="140" font-weight="700" text-anchor="middle" fill="#fff">${rotulo}</text></svg>`;

function sessao(win) {
  win.localStorage.setItem('token', 'token-de-teste');
  win.localStorage.setItem('user', JSON.stringify(ME));
}

function apiSimulada() {
  cy.intercept('GET', '**/api/users/perfil', { ...ME, photos: [], modo_discreto: false });
  cy.intercept('GET', '**/api/conversas', [conversa(41, ANA), conversa(42, CAIO)]).as('conversas');
  cy.intercept('GET', '**/api/*/mensagens*', { messages: [], pagination: { total: 0, page: 1, limit: 20, hasNext: false } });
  cy.intercept('POST', '**/api/conversas/*/entregue', { success: true });
  cy.intercept('POST', '**/api/conversas/*/ler', { success: true });
  cy.intercept('GET', 'https://fotos.exemplo.test/*', (req) => {
    const nome = req.url.split('/').pop().replace('.svg', '');
    req.reply({ statusCode: 200, headers: { 'content-type': 'image/svg+xml' }, body: svg(nome.toUpperCase(), CORES[nome] || ['#444', '#888']) });
  });
}

const abrir = (id, { largura = 1280, altura = 720 } = {}) => {
  apiSimulada();
  cy.viewport(largura, altura);
  cy.visit(`${APP}/chat/${id}`, { onBeforeLoad: sessao });
  cy.get('.chat-header', { timeout: 15000 }).should('be.visible');
};

// Toque rápido (< 250 ms) numa das metades da foto.
const toque = (lado) => cy.get(S).then(($s) => {
  const x = lado === 'dir' ? $s.outerWidth() - 6 : 6;
  const y = $s.outerHeight() * 0.8;
  cy.wrap($s).trigger('pointerdown', x, y, PONTEIRO).trigger('pointerup', x, y, PONTEIRO);
});

describe('Chat: painel do perfil com fotos em Stories', () => {
  it('desktop: 3 colunas com fotos, idade, formato, gênero, localização e bio', () => {
    abrir(41);
    cy.get('.chat-page').should('have.class', 'has-profile');
    cy.get('[data-testid=profile-panel]').should('be.visible').invoke('outerWidth').should('be.within', 340, 381);
    cy.get('[data-testid=profile-stories-bar]').should('have.length', 3);
    cy.get('[data-testid=profile-panel]').within(() => {
      cy.contains('.profile-panel__name', 'Ana Clara');
      cy.contains('.profile-panel__age', '30');
      cy.contains('.profile-chip', 'Casal');
      cy.contains('.profile-chip', 'Mulher');
      cy.contains('[data-testid=profile-location]', 'Recife · Boa Viagem');
      cy.contains('.profile-panel__bio', 'Sempre topo um bom papo.');
    });
  });

  it('a foto ativa enche em 4,5 s, avança sozinha e volta ao início', () => {
    abrir(41);
    cy.get(S).should('have.attr', 'data-state', 'playing');
    let t1;
    cy.get(S, { timeout: 7000 }).should('have.attr', 'data-index', '1').then(() => { t1 = performance.now(); });
    cy.get(S, { timeout: 7000 }).should('have.attr', 'data-index', '2').then(() => {
      expect(performance.now() - t1, 'tempo de uma foto (ms)').to.be.within(4000, 5400);
    });
    cy.get(S, { timeout: 7000 }).should('have.attr', 'data-index', '0');
  });

  it('metade direita avança, esquerda volta; segurar pausa e soltar retoma', () => {
    abrir(41);
    cy.get(S).should('have.attr', 'data-state', 'playing');
    toque('dir'); // zera a barra: os próximos toques cabem nos 4,5 s
    cy.get(S).invoke('attr', 'data-index').then((v) => {
      const j = Number(v);
      toque('dir');
      cy.get(S).should('have.attr', 'data-index', String((j + 1) % 3));
      toque('esq');
      cy.get(S).should('have.attr', 'data-index', String(j));
    });
    cy.get(S).then(($s) => {
      const parada = $s.attr('data-index');
      const x = $s.outerWidth() - 6;
      const y = $s.outerHeight() * 0.8;
      cy.wrap($s).trigger('pointerdown', x, y, PONTEIRO);
      cy.get(S).should('have.attr', 'data-state', 'paused');
      cy.wait(5500);
      cy.get(S).should('have.attr', 'data-index', parada);
      cy.wrap($s).trigger('pointerup', x, y, PONTEIRO);
      cy.get(S).should('have.attr', 'data-index', parada).and('have.attr', 'data-state', 'playing');
    });
  });

  it('o botão do cabeçalho recolhe o painel e a escolha é lembrada', () => {
    abrir(41);
    cy.get('[data-testid=chat-profile-toggle]').should('have.attr', 'aria-expanded', 'true').click();
    cy.get('[data-testid=profile-panel]').should('not.exist');
    cy.reload();
    cy.get('.chat-header', { timeout: 15000 }).should('be.visible');
    cy.get('[data-testid=profile-panel]').should('not.exist');
    cy.get('[data-testid=chat-header-contact]').click();
    cy.get('[data-testid=profile-panel]').should('be.visible');
  });

  it('telas menores: o perfil abre em gaveta e fecha com Esc', () => {
    abrir(41, { largura: 900, altura: 720 });
    cy.get('[data-testid=profile-panel]').should('not.exist');
    cy.get('[data-testid=chat-profile-toggle]').click();
    cy.get('[data-testid=profile-drawer]').should('be.visible');
    cy.get('body').type('{esc}');
    cy.get('[data-testid=profile-drawer]').should('not.exist');
  });

  it('sem fotos: cartão com iniciais; Modo Discreto: localização oculta', () => {
    abrir(42);
    cy.get('[data-testid=profile-stories-empty]').should('be.visible').and('contain', 'CL');
    cy.get('[data-testid=profile-stories-bar]').should('not.exist');
    cy.contains('[data-testid=profile-location]', 'Localização oculta · Perto de você');
    cy.contains('.profile-panel__bio.is-empty', 'ainda não escreveu uma bio');
  });

  it('Desfazer match: pede confirmação e usa DELETE /api/conversas/:id/match', () => {
    abrir(41);
    cy.intercept('DELETE', '**/api/conversas/41/match', { success: true, conversation_id: 41 }).as('desfazer');
    cy.get('[data-testid=profile-unmatch]').click();
    cy.get('[data-testid=confirm-dialog]').should('contain', 'Desfazer o match com Ana Clara?');
    cy.contains('.confirm-dialog__btn', 'Cancelar').click();
    cy.get('[data-testid=confirm-dialog]').should('not.exist');
    cy.get('[data-testid=profile-unmatch]').click();
    cy.get('[data-testid=confirm-dialog-confirm]').click();
    cy.wait('@desfazer');
    cy.location('pathname').should('eq', '/chat');
    cy.contains('.chat-toast', 'Match com Ana Clara desfeito.').should('be.visible');
    cy.contains('.conv-row', 'Ana Clara').should('not.exist');
  });

  it('Denunciar / Bloquear → Denunciar: usa o fluxo existente (POST /api/denunciar)', () => {
    abrir(41);
    cy.intercept('POST', '**/api/denunciar', { statusCode: 201, body: { report_id: 1 } }).as('denuncia');
    cy.get('[data-testid=profile-safety]').click();
    cy.get('[data-testid=safety-sheet]').should('be.visible');
    cy.get('[data-testid=safety-sheet-report]').click();
    cy.get('.report-option-btn').first().click();
    cy.wait('@denuncia').its('request.body').should('deep.include', { reported_id: 'u-ana' });
    cy.contains('.chat-toast', 'Denúncia enviada').should('be.visible');
  });
});

// Legibilidade nos temas claro e escuro: mede o contraste (WCAG) de TODO
// texto visível contra o fundo real (somando camadas semitransparentes) nas
// telas e modais novos. Falha se algum texto ficar abaixo de 3:1 — é o que
// acontece com "texto escuro em fundo escuro" ou "branco no branco".
// Hermético: API simulada com cy.intercept. Só precisa do `npm run dev` (5173).

const APP = 'http://localhost:5173';
const STORAGE_KEY = 'openest-theme-mode';
const ME = { id: 'u-me', name: 'Teste Tres', email: 'eu@exemplo.com' };
const BIA = { id: '0b0b0b0b-0000-4000-8000-000000000001', name: 'Bia Lima', avatar: null, relationship_status: 'individual', relationship_label: 'Individual' };
const agora = new Date().toISOString();
const amanha = new Date(Date.now() + 86400000).toISOString();
const MINIMO = 3;

// ── Contraste ───────────────────────────────────────────────────────────────
function parseCor(valor) {
  const v = String(valor || '').trim();
  let m = /^rgba?\(([^)]+)\)$/.exec(v);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  m = /^color\(srgb\s+([^)]+)\)$/.exec(v);
  if (m) {
    const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number);
    return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 };
  }
  return null;
}
const misturar = (cima, baixo) => ({
  r: cima.r * cima.a + baixo.r * (1 - cima.a),
  g: cima.g * cima.a + baixo.g * (1 - cima.a),
  b: cima.b * cima.a + baixo.b * (1 - cima.a),
  a: 1,
});
function luminancia({ r, g, b }) {
  const canal = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}
const razao = (a, b) => {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

// Fundo efetivo: empilha os fundos dos ancestrais até achar um opaco.
function fundoDe(win, el) {
  const camadas = [];
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    const est = win.getComputedStyle(n);
    if (est.backgroundImage && est.backgroundImage !== 'none' && !est.backgroundImage.includes('gradient')) return null; // texto sobre foto
    const cor = parseCor(est.backgroundColor);
    if (cor && cor.a > 0) {
      camadas.push(cor);
      if (cor.a >= 1) break;
    }
  }
  let base = { r: 255, g: 255, b: 255, a: 1 };
  for (let i = camadas.length - 1; i >= 0; i--) base = camadas[i].a >= 1 ? camadas[i] : misturar(camadas[i], base);
  return base;
}

function textosIlegiveis(win, raiz) {
  const problemas = [];
  const vistos = new Set();
  const walker = win.document.createTreeWalker(raiz, win.NodeFilter.SHOW_TEXT);
  for (let no = walker.nextNode(); no; no = walker.nextNode()) {
    const texto = no.textContent.trim();
    const el = no.parentElement;
    if (!texto || !el || vistos.has(el)) continue;
    vistos.add(el);
    if (el.closest('[aria-hidden="true"], .stories, button:disabled, [hidden], img')) continue;
    const est = win.getComputedStyle(el);
    const caixa = el.getBoundingClientRect();
    if (est.visibility === 'hidden' || est.display === 'none' || Number(est.opacity) === 0 || caixa.width < 2 || caixa.height < 2) continue;
    const fundo = fundoDe(win, el);
    const cor = parseCor(est.color);
    if (!fundo || !cor) continue;
    const valor = razao(cor.a < 1 ? misturar(cor, fundo) : cor, fundo);
    if (valor < MINIMO) problemas.push(`"${texto.slice(0, 40)}" ${valor.toFixed(2)}:1 (${est.color} sobre rgb(${Math.round(fundo.r)}, ${Math.round(fundo.g)}, ${Math.round(fundo.b)}))`);
  }
  return problemas;
}

function legivel(seletor) {
  cy.get(seletor).should('be.visible');
  // Espera as animações de entrada (fade/escala) terminarem antes de medir.
  cy.wait(450);
  cy.window().then((win) => {
    cy.get(seletor).then(($el) => {
      const problemas = textosIlegiveis(win, $el[0]);
      expect(problemas, `textos ilegíveis em ${seletor}:\n${problemas.join('\n')}`).to.have.length(0);
    });
  });
}

// ── Cenários ────────────────────────────────────────────────────────────────
const hub = () => ({
  id: 7, name: 'teste2', description: 'Encontros e conversas', avatar_url: null, category: 'Geral', privacy: 'open', member_count: 2, created_at: agora,
  membership: { role: 'admin', status: 'active' }, is_admin: true, can_add_members: true, pending_requests: 0,
  announcements: { id: 70, name: 'Avisos', is_announcement: true, is_default: true, joined: true, member_count: 2, unread: 0, last_message: { id: 1, type: 'system', text: 'Bia Lima agora faz parte da comunidade', created_at: agora } },
  groups: [{ id: 71, name: 'Geral', is_announcement: false, is_default: true, joined: true, member_count: 2, unread: 2, last_message: { id: 2, type: 'text', text: 'Oi!', sender_name: 'Bia Lima', is_mine: false, created_at: agora } }],
  other_groups: [],
  events: { next: { id: 90, title: 'Luau', event_date: amanha, going: true, going_count: 2, confirmedCount: 2, confirmedUsers: [ME, BIA] }, upcoming_count: 1, past_count: 0 },
});

function sessao(tema) {
  return (win) => {
    win.localStorage.setItem('token', 'token-de-teste');
    win.localStorage.setItem('user', JSON.stringify(ME));
    win.localStorage.setItem(STORAGE_KEY, tema);
  };
}

['light', 'dark'].forEach((tema) => {
  describe(`Legibilidade — tema ${tema === 'light' ? 'claro' : 'escuro'}`, () => {
    beforeEach(() => {
      cy.viewport(1280, 820);
      cy.intercept('GET', '**/api/users/perfil', { ...ME, bio: 'Oi', photos: [], modo_discreto: false, status_relacionamento: 'individual', gender: 'Mulher' });
      cy.intercept('GET', '**/api/interactions/received', {
        count: 1,
        likes: [{ ...BIA, age: 29, bio: 'Amo praia', photos: [], source: 'community', communityId: 7, communityName: 'teste2' }],
      });
      cy.intercept('GET', `**/api/users/${BIA.id}`, { ...BIA, age: 29, bio: 'Amo praia', photos: [], commonCommunities: [{ id: 7, name: 'teste2' }], relationshipWithMe: 'liked_me', conversationId: null });
    });

    it('Quem curtiu você, perfil com Stories e "É um Match!"', () => {
      cy.intercept('POST', '**/api/interactions', { statusCode: 201, body: { matched: true, status: 'matched', conversationId: 40 } });
      cy.visit(`${APP}/likes`, { onBeforeLoad: sessao(tema) });
      cy.get('html').should('have.attr', 'data-theme', tema);
      legivel('[data-testid=likes-page]');
      legivel('.app-sidebar');

      cy.get(`[data-testid=like-photos-${BIA.id}]`).click();
      legivel('.member-profile__info');
      cy.get('[data-testid=member-profile-action-like_back]').click();
      legivel('[data-testid=match-celebration]');
    });

    it('Ajustes: modal de senha com erro e aviso (toast) no tema', () => {
      cy.intercept('PATCH', '**/api/users/change-password', { statusCode: 400, body: { error: 'A senha atual está incorreta.' } });
      cy.intercept('PATCH', '**/api/users/perfil', { statusCode: 500, body: { error: 'falhou' } });
      cy.visit(`${APP}/settings`, { onBeforeLoad: sessao(tema) });
      legivel('.settings-premium-card');

      cy.contains('button', 'Alterar senha').click();
      cy.get('[aria-label="Senha atual"]').type('errada');
      cy.get('[aria-label="Nova senha"]').type('NovaSenha1');
      cy.get('[aria-label="Confirmar nova senha"]').type('NovaSenha1');
      cy.get('[data-testid=change-password-form]').submit();
      cy.get('[data-testid=change-password-error]').should('contain', 'A senha atual está incorreta.');
      legivel('.modal-content-card');
      cy.contains('button', 'Cancelar').click();

      cy.get('.ui-switch input').first().click({ force: true });
      legivel('[data-testid=feedback-erro]');
    });

    it('Encontros: cards (comunidade e convite) e confirmação no tema', () => {
      cy.intercept('GET', '**/api/events/meus-encontros*', [
        { id: 'comm-90', titulo: 'Luau', data_encontro: amanha, local: 'Praia', matchId: null, matchName: 'teste2', fotos: [], tipo: 'comunidade', communityId: 7, otherUserId: null, confirmedCount: 2, confirmedUsers: [ME, BIA] },
        {
          id: 'convite-12', titulo: 'Jantar', data_encontro: amanha, local: 'Centro', matchId: 40, matchName: 'Bia Lima', fotos: [], tipo: 'convite', otherUserId: BIA.id,
          confirmation: 'waiting_them', confirmedCount: 1,
          participants: [{ ...ME, is_me: true, status: 'confirmed' }, { ...BIA, is_me: false, status: 'pending' }],
        },
      ]);
      cy.visit(`${APP}/events`, { onBeforeLoad: sessao(tema) });
      cy.contains('Seus encontros e eventos confirmados');
      legivel('.events-content');
      cy.contains('button', 'Cancelar convite').click();
      legivel('[data-testid=confirm-dialog]');
    });

    it('Comunidades: hub e lista de participantes', () => {
      cy.intercept('GET', '**/api/communities/7', hub());
      cy.intercept('GET', '**/api/communities/7/members', { members: [{ ...ME, role: 'admin' }, { ...BIA, role: 'member' }] });
      cy.intercept('GET', '**/api/communities/7/requests', { requests: [] });
      cy.visit(`${APP}/communities/7`, { onBeforeLoad: sessao(tema) });
      legivel('[data-testid=community-hub]');
      cy.get('.community-hero__members').click();
      legivel('[data-testid=members-modal]');
    });

    it('Editar perfil: formulário e confirmação de apagar foto', () => {
      cy.intercept('GET', '**/api/users/perfil', {
        ...ME, bio: 'Oi', modo_discreto: false, status_relacionamento: 'casal', gender: 'Mulher', birth_date: '1995-05-10',
        photos: ['https://res.cloudinary.com/demo/image/upload/sample.jpg', 'https://res.cloudinary.com/demo/image/upload/couple.jpg'],
      });
      cy.visit(`${APP}/edit-profile`, { onBeforeLoad: sessao(tema) });
      cy.get('#edit-gender').should('have.value', 'Mulher');
      legivel('form');
      cy.get('.remove-item-btn').first().click({ force: true });
      legivel('[data-testid=confirm-dialog]');
    });
  });
});

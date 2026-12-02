// Auditoria final (web): o que foi corrigido nesta rodada, ponta a ponta.
//   • Ajustes → Alterar senha funciona (antes o "Salvar" só fechava o modal);
//   • Encontros → "Cancelar convite" confirma num modal do tema (sem confirm());
//   • Editar perfil → apagar foto confirma no tema e a tela atualiza sem F5;
//     o gênero é editável e vai para a API;
//   • Descobrir → "É um Match!" abre a CONVERSA certa (antes /chat/<id do usuário>).
// Hermético: API simulada com cy.intercept. Só precisa do `npm run dev` (5173).

const APP = 'http://localhost:5173';
const ME = { id: 'u-me', name: 'Teste Tres', email: 'eu@exemplo.com' };
const FOTO_1 = 'https://res.cloudinary.com/demo/image/upload/sample.jpg';
const FOTO_2 = 'https://res.cloudinary.com/demo/image/upload/couple.jpg';
const FOTO_LOCAL = `${APP}/src/assets/hero.png`;
const amanha = new Date(Date.now() + 86400000).toISOString();

function sessao(win) {
  win.localStorage.setItem('token', 'token-de-teste');
  win.localStorage.setItem('user', JSON.stringify(ME));
}

describe('Auditoria final — web', () => {
  beforeEach(() => {
    cy.viewport(1280, 820);
    cy.intercept('GET', '**/api/interactions/received', { count: 0, likes: [] });
    cy.intercept('GET', '**/api/conversas', []);
  });

  it('Ajustes: alterar senha valida, chama a API e avisa no tema', () => {
    cy.intercept('GET', '**/api/users/perfil', { ...ME, photos: [], modo_discreto: false });
    cy.intercept('PATCH', '**/api/users/change-password', (req) => {
      req.reply(req.body.currentPassword === 'certa'
        ? { statusCode: 200, body: { message: 'Senha alterada com sucesso!' } }
        : { statusCode: 400, body: { error: 'A senha atual está incorreta.' } });
    }).as('senha');
    cy.visit(`${APP}/settings`, { onBeforeLoad: sessao });

    cy.contains('button', 'Alterar senha').click();
    cy.get('[aria-label="Senha atual"]').type('certa');
    cy.get('[aria-label="Nova senha"]').type('NovaSenha1');
    cy.get('[aria-label="Confirmar nova senha"]').type('Outra');
    cy.get('[data-testid=change-password-form]').submit();
    cy.get('[data-testid=change-password-error]').should('contain', 'A confirmação não confere');
    cy.get('@senha.all').should('have.length', 0);

    cy.get('[aria-label="Senha atual"]').clear().type('errada');
    cy.get('[aria-label="Confirmar nova senha"]').clear().type('NovaSenha1');
    cy.get('[data-testid=change-password-form]').submit();
    cy.wait('@senha').its('request.body').should('deep.equal', { currentPassword: 'errada', newPassword: 'NovaSenha1' });
    cy.get('[data-testid=change-password-error]').should('contain', 'A senha atual está incorreta.');

    cy.get('[aria-label="Senha atual"]').clear().type('certa');
    cy.get('[data-testid=change-password-form]').submit();
    cy.wait('@senha');
    cy.get('[data-testid=change-password-form]').should('not.exist');
    cy.get('[data-testid=feedback-sucesso]').should('contain', 'Senha alterada com sucesso!');
  });

  it('Encontros: "Cancelar convite" confirma no tema; "Voltar" não cancela nada', () => {
    cy.intercept('GET', '**/api/users/perfil', { ...ME, photos: [] });
    cy.intercept('GET', '**/api/events/meus-encontros*', [{
      id: 'convite-12', titulo: 'Jantar', data_encontro: amanha, local: 'Centro', matchId: 40, matchName: 'Bia Lima', fotos: [], tipo: 'convite',
      otherUserId: 'bia', confirmation: 'waiting_them', confirmedCount: 1,
      participants: [{ ...ME, is_me: true, status: 'confirmed' }, { id: 'bia', name: 'Bia Lima', is_me: false, status: 'pending' }],
    }]);
    cy.intercept('DELETE', '**/api/events/cancelar/convite-12', { success: true, tipo: 'convite', status: 'cancelado' }).as('cancelar');
    cy.visit(`${APP}/events`, { onBeforeLoad: sessao });

    cy.on('window:confirm', () => { throw new Error('window.confirm não deveria aparecer'); });
    cy.contains('button', 'Cancelar convite').click();
    cy.get('[data-testid=confirm-dialog]').should('contain', 'Cancelar o convite enviado?').and('contain', 'O match e a conversa continuam.');
    cy.contains('[data-testid=confirm-dialog] button', 'Voltar').click();
    cy.get('[data-testid=confirm-dialog]').should('not.exist');
    cy.get('@cancelar.all').should('have.length', 0);

    cy.contains('button', 'Cancelar convite').click();
    cy.get('[data-testid=confirm-dialog-confirm]').click();
    cy.wait('@cancelar');
    cy.get('[aria-label="Encontro com Bia Lima"]').should('not.exist');
  });

  it('Editar perfil: apagar foto confirma no tema e atualiza sem F5; gênero vai para a API', () => {
    cy.intercept('GET', '**/api/users/perfil', {
      ...ME, bio: 'Oi', modo_discreto: false, status_relacionamento: 'individual', gender: '', birth_date: '1995-05-10', photos: [FOTO_1, FOTO_2],
    });
    cy.intercept('PUT', '**/api/users/perfil', (req) => {
      req.reply({ statusCode: 200, body: { message: 'ok', user: { ...ME, photos: req.body.photos, foto_url: req.body.photos?.[0] || null, name: req.body.name || ME.name } } });
    }).as('salvar');
    cy.visit(`${APP}/edit-profile`, { onBeforeLoad: sessao });

    cy.on('window:confirm', () => { throw new Error('window.confirm não deveria aparecer'); });
    cy.get('.remove-item-btn').should('have.length', 2).first().click({ force: true });
    cy.get('[data-testid=confirm-dialog]').should('contain', 'Apagar esta foto?');
    cy.get('[data-testid=confirm-dialog-confirm]').click();
    cy.wait('@salvar').its('request.body.photos').should('deep.equal', [FOTO_2]);
    cy.get('.remove-item-btn').should('have.length', 1);
    cy.get('[data-testid=feedback-sucesso]').should('contain', 'Foto apagada.');

    cy.get('#edit-gender').type('Mulher');
    cy.contains('button', 'Salvar alterações').click();
    cy.wait('@salvar').its('request.body').should('include', { gender: 'Mulher' });
    cy.location('pathname').should('eq', '/discovery');
  });

  it('Descobrir: "É um Match!" com as duas fotos abre a conversa do match', () => {
    cy.intercept('GET', '**/api/users/perfil', { ...ME, photos: [], modo_discreto: false });
    cy.intercept('GET', '**/api/users/buscar*', {
      perfis: [{ id: 'p1', name: 'Marina', birth_date: '1996-05-01', foto_url: FOTO_LOCAL, photos: [FOTO_LOCAL] }],
      hasMore: false,
    });
    cy.intercept('POST', '**/api/curtir/p1', { match: true, data: true, conversationId: 77 }).as('curtir');
    cy.visit(`${APP}/discovery`, { onBeforeLoad: sessao });
    cy.contains('.info-box h2', 'Marina').should('be.visible');

    cy.get('[aria-label="Curtir perfil"]').click();
    cy.wait('@curtir');
    cy.get('[data-testid=match-celebration]')
      .should('contain', 'É um Match!')
      .and('contain', 'Você e Marina curtiram um ao outro.');
    cy.get('[data-testid=match-celebration-me]').should('be.visible');
    cy.get('[data-testid=match-celebration-other]').should('be.visible');
    cy.get('[data-testid=match-open-chat]').click();
    cy.location('pathname').should('eq', '/chat/77');
  });
});

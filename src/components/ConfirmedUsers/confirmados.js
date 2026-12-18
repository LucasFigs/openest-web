// "Ana", "Ana e Bia", "Ana, Bia e Caio", "Ana, Bia e mais 3" (eu viro "Você").
export function nomesConfirmados(users = [], meuId = '') {
  const nomes = users.map((u) => (String(u.id) === String(meuId) ? 'Você' : u.name || 'Alguém'));
  if (nomes.length <= 1) return nomes[0] || '';
  if (nomes.length <= 3) return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
  return `${nomes.slice(0, 2).join(', ')} e mais ${nomes.length - 2}`;
}

// Frase do encontro 1:1: quem já confirmou e quem falta responder.
export function frase1a1(evento) {
  const outro = evento?.participants?.find((p) => !p.is_me)?.name || evento?.matchName || 'a outra pessoa';
  switch (evento?.confirmation) {
    case 'confirmed': return `Confirmado por você e ${outro}`;
    case 'waiting_them': return `Aguardando resposta de ${outro}`;
    case 'waiting_me': return `${outro} confirmou · falta sua resposta`;
    case 'none': return 'Ninguém confirmou ainda · combinem pelo chat';
    default: return null;
  }
}

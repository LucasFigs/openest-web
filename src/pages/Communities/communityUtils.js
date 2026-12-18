// Funções puras das Comunidades (formatação e cores), sem JSX.

export const iniciais = (nome = '') => String(nome)
  .trim()
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((p) => p[0]?.toUpperCase())
  .join('') || '?';

// Cor estável por pessoa (nome do remetente nos grupos), só com tokens do tema.
const CORES = [
  'var(--color-accent)',
  'var(--color-success-text)',
  'var(--color-warning-text)',
  'var(--color-read-tick-surface)',
  'var(--color-danger-text)',
];
export function corDoRemetente(id = '') {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CORES[h % CORES.length];
}

export const participantes = (n) => `${n} ${n === 1 ? 'participante' : 'participantes'}`;
export const membros = (n) => `${n} ${n === 1 ? 'membro' : 'membros'}`;

export function formatarDataEvento(valor) {
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function diaEMes(valor) {
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return { dia: '--', mes: '' };
  return {
    dia: String(d.getDate()).padStart(2, '0'),
    mes: d.toLocaleString('pt-BR', { month: 'short' }).replace('.', ''),
  };
}

// Prévia de uma mensagem nas listas: "Ana: oi" (ou só o texto do sistema).
export function previaDaUltima(ultima) {
  if (!ultima) return null;
  if (ultima.type === 'system') return ultima.text;
  const autor = ultima.is_mine ? 'Você' : ultima.sender_name;
  return autor ? `${autor}: ${ultima.text}` : ultima.text;
}

// Valor para <input type="datetime-local"> (hora local, sem segundos).
export function paraInputDataHora(data) {
  const d = new Date(data);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

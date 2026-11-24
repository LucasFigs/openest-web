// Estado de alcance do backend, para o aviso "Conectando ao servidor Openest...".
// Fica offline quando o axios recebe um erro de REDE (sem resposta HTTP) ou o
// Socket.IO perde o transporte. Enquanto offline, testa GET /health a cada
// poucos segundos e volta a online assim que o `node src/server.js` subir.
import { API_URL } from './apiBase';

const RETRY_MS = 3000;
const listeners = new Set();
let online = true;
let timer = null;

const emit = () => listeners.forEach((fn) => fn(online));

export const isServerOnline = () => online;

export function subscribeServerStatus(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function markServerOnline() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (!online) {
    online = true;
    emit();
  }
}

async function probe() {
  timer = null;
  try {
    const res = await fetch(`${API_URL}/health`, { cache: 'no-store' });
    // Qualquer resposta HTTP prova que o servidor está de pé.
    if (res) return markServerOnline();
  } catch {
    // ainda fora do ar
  }
  if (!online && !timer) timer = setTimeout(probe, RETRY_MS);
}

export function markServerOffline() {
  if (online) {
    online = false;
    emit();
  }
  if (!timer) timer = setTimeout(probe, RETRY_MS);
}

// Erro do axios sem resposta (ERR_NETWORK, timeout, DNS, túnel caído).
// Respostas 4xx/5xx NÃO contam: o servidor respondeu.
export function isNetworkError(error) {
  if (!error || error.response) return false;
  if (error.code === 'ERR_CANCELED') return false;
  return error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT' || !!error.request;
}

// Erro do Socket.IO de transporte (servidor inalcançável), não de autenticação.
export function isSocketTransportError(error) {
  if (!error) return false;
  return error.type === 'TransportError' || /xhr poll error|websocket error|timeout/i.test(error.message || '');
}

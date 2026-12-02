// Estado de alcance do backend, para o aviso "Conectando ao servidor Openest...".
// Fica offline quando o axios recebe um erro de REDE (sem resposta HTTP) ou o
// Socket.IO perde o transporte. Enquanto offline, testa GET /health em cada URL
// candidata (principal → reservas → localhost:3000) a cada poucos segundos e
// passa a usar a primeira que responder.
import { getApiCandidates, getApiUrl, setApiUrl } from './apiBase';

const RETRY_MS = 3000;
const PROBE_TIMEOUT_MS = 4000;
const listeners = new Set();
let online = true;
let timer = null;
let probing = false;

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

async function responde(url) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = controller ? setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS) : null;
  try {
    // Qualquer resposta HTTP prova que o servidor está de pé.
    await fetch(`${url}/health`, { cache: 'no-store', signal: controller?.signal });
    return true;
  } catch {
    return false;
  } finally {
    if (t) clearTimeout(t);
  }
}

// Procura uma URL viva, na ordem de preferência. Devolve true se achou.
async function probe() {
  timer = null;
  if (probing) return false;
  probing = true;
  try {
    for (const url of getApiCandidates()) {
      if (await responde(url)) {
        setApiUrl(url);
        markServerOnline();
        return true;
      }
    }
  } finally {
    probing = false;
  }
  if (!online && !timer) timer = setTimeout(probe, RETRY_MS);
  return false;
}

export function markServerOffline() {
  if (online) {
    online = false;
    emit();
  }
  if (!timer && !probing) timer = setTimeout(probe, RETRY_MS);
}

// Checagem ao abrir o app: se a URL atual não responde, já troca para uma
// reserva antes do primeiro login (em vez de esperar um erro).
export async function checkServerNow() {
  if (await responde(getApiUrl())) return markServerOnline();
  if (!(await probe())) markServerOffline();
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

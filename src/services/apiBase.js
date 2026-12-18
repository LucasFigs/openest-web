// Única fonte da URL do backend (axios, Socket.IO e qualquer link de mídia).
//
// VITE_API_URL = URL principal da API (ex.: https://xxx.trycloudflare.com),
// SEM /api no fim. Barras finais são removidas para nunca gerar `//api/...`.
//
// Reserva: se a principal não responder (túnel caiu), o app passa sozinho para
// as reservas — VITE_API_FALLBACK_URLS (vírgula) e, sempre, http://localhost:3000
// (funciona no navegador do próprio notebook com a API rodando).
const LOCALHOST = 'http://localhost:3000';

export function normalizeApiUrl(raw) {
  const url = String(raw || '').trim().replace(/\/+$/, '');
  // Aceita também quem colar a URL já com /api no fim.
  return url.replace(/\/api$/i, '');
}

function montarCandidatas(env) {
  const lista = [
    env.VITE_API_URL,
    ...String(env.VITE_API_FALLBACK_URLS || '').split(','),
    LOCALHOST,
  ].map(normalizeApiUrl).filter(Boolean);
  return [...new Set(lista)];
}

const CANDIDATAS = montarCandidatas(import.meta.env);
let atual = CANDIDATAS[0];
const listeners = new Set();

export const getApiCandidates = () => CANDIDATAS.slice();
export const getApiUrl = () => atual;
export const getApiBaseUrl = () => `${atual}/api`;

export function setApiUrl(url) {
  const nova = normalizeApiUrl(url);
  if (!nova || nova === atual) return;
  atual = nova;
  listeners.forEach((fn) => fn(atual));
}

export function onApiUrlChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Monta uma URL absoluta para caminhos relativos devolvidos pela API.
export function apiUrl(path = '') {
  if (!path) return atual;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return `${atual}/${String(path).replace(/^\/+/, '')}`;
}

// Única fonte da URL do backend (axios, Socket.IO e qualquer link de mídia).
// Na Vercel: VITE_API_URL = URL da API (ex.: https://xxx.trycloudflare.com),
// SEM /api no fim. Barras finais são removidas para nunca gerar `//api/...`.
const FALLBACK = 'http://localhost:3000';

export function normalizeApiUrl(raw) {
  const url = String(raw || '').trim().replace(/\/+$/, '');
  // Aceita também quem colar a URL já com /api no fim.
  return (url || FALLBACK).replace(/\/api$/i, '');
}

export const API_URL = normalizeApiUrl(import.meta.env.VITE_API_URL);
export const API_BASE_URL = `${API_URL}/api`;

// Monta uma URL absoluta para caminhos relativos devolvidos pela API.
export function apiUrl(path = '') {
  if (!path) return API_URL;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return `${API_URL}/${String(path).replace(/^\/+/, '')}`;
}

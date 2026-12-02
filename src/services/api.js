import axios from 'axios';
import { getApiBaseUrl } from './apiBase';
import { isNetworkError, markServerOffline, markServerOnline } from './serverStatus';

// ngrok grátis: sem este cabeçalho o navegador recebe a página de aviso do
// ngrok (HTML) no lugar do JSON. Inofensivo nas outras URLs.
const api = axios.create({
  headers: { 'ngrok-skip-browser-warning': '1' },
  baseURL: getApiBaseUrl(),
});

// Injeta o token automaticamente se ele existir no localStorage
api.interceptors.request.use((config) => {
  // URL viva no momento (principal ou reserva, ver apiBase/serverStatus).
  config.baseURL = getApiBaseUrl();
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Sessão expirada / token inválido / conta banida: qualquer 401 de uma
// chamada AUTENTICADA encerra a sessão e leva ao login (o AuthContext registra
// o que fazer). Antes não havia tratamento global: com o token vencido cada
// tela ficava vazia, com erro solto ou carregando para sempre.
// Ficam de fora: o próprio login/cadastro (senha errada também é 401, mas sem
// token) e o admin offline de demonstração (token falso, sem backend).
const TOKEN_ADMIN_OFFLINE = 'fake-jwt-token-admin';
let aoExpirarSessao = null;
let sessaoEncerrada = false;
export const definirAoExpirarSessao = (fn) => {
  aoExpirarSessao = fn;
  sessaoEncerrada = false;
};

export function tratarNaoAutorizado(error) {
  if (error?.response?.status !== 401 || sessaoEncerrada || !aoExpirarSessao) return false;
  const headers = error.config?.headers || {};
  const enviouToken = Boolean(headers.Authorization || headers.authorization);
  const url = String(error.config?.url || '');
  if (!enviouToken || /\/users\/(login|register)(\?|$)/.test(url)) return false;
  const token = localStorage.getItem('token');
  if (!token || token === TOKEN_ADMIN_OFFLINE) return false;
  sessaoEncerrada = true; // vários pedidos falhando juntos: encerra uma vez só
  aoExpirarSessao(error.response.data?.code === 'account_banned' ? 'banida' : 'expirada');
  return true;
}

// Aviso "Conectando ao servidor Openest...": qualquer resposta HTTP prova que
// o backend está de pé; só erro de rede (sem resposta) liga o aviso.
api.interceptors.response.use(
  (response) => {
    markServerOnline();
    return response;
  },
  (error) => {
    if (isNetworkError(error)) markServerOffline();
    else if (error?.response) markServerOnline();
    tratarNaoAutorizado(error);
    return Promise.reject(error);
  },
);

export default api;

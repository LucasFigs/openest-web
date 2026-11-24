import axios from 'axios';
import { API_BASE_URL } from './apiBase';
import { isNetworkError, markServerOffline, markServerOnline } from './serverStatus';

const api = axios.create({
  baseURL: API_BASE_URL,
});

// Injeta o token automaticamente se ele existir no localStorage
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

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
    return Promise.reject(error);
  },
);

export default api;

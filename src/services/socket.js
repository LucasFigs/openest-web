import { io } from 'socket.io-client';
import { getApiUrl, onApiUrlChange } from './apiBase';
import { isSocketTransportError, markServerOffline, markServerOnline } from './serverStatus';

const socket = io(getApiUrl(), {
  autoConnect: false, // Só conecta após o login
  // Túnel oscilando na apresentação: tenta para sempre, até 5 s entre tentativas.
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  transports: ['websocket', 'polling'],
  // Polling via túnel ngrok grátis: pula a página de aviso (ver api.js).
  extraHeaders: { 'ngrok-skip-browser-warning': '1' },
});

socket.on('connect', markServerOnline);
socket.on('connect_error', (error) => {
  if (isSocketTransportError(error)) markServerOffline();
});
socket.on('disconnect', (reason) => {
  // Logout (`io client disconnect`) e kick do servidor não são queda de rede.
  if (reason === 'transport close' || reason === 'transport error' || reason === 'ping timeout') {
    markServerOffline();
  }
});

// Trocou de URL (túnel ↔ localhost): as próximas (re)conexões usam a nova e,
// se o socket estava ativo, reconecta já nela.
onApiUrlChange((url) => {
  socket.io.uri = url;
  if (socket.active) {
    socket.disconnect();
    socket.connect();
  }
});

export const connectSocket = (token) => {
  socket.auth = { token };
  socket.connect();
};

export const disconnectSocket = () => {
  // Também cancela tentativas de reconexão em andamento (não só a conexão ativa).
  socket.disconnect();
};

export default socket;

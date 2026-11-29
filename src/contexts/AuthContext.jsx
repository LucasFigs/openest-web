import React, { createContext, useState, useEffect, useCallback, useRef } from 'react';
import api, { definirAoExpirarSessao } from '../services/api';
import { getUserAvatar } from '../utils/avatar';
import { connectSocket, disconnectSocket } from '../services/socket';

// Token do admin offline (não existe no backend): não abre socket com ele.
const OFFLINE_ADMIN_TOKEN = 'fake-jwt-token-admin';

// Por que a sessão caiu ('expirada' | 'banida'): a tela de login lê e mostra.
export const AVISO_SESSAO_KEY = 'openest:aviso-sessao';

// Campos de foto sempre coerentes: `avatar` é recalculado das fotos (a 1ª da
// galeria ou o foto_url), para nunca ficar com uma foto antiga.
function comAvatar(usuario) {
  if (!usuario) return usuario;
  return { ...usuario, avatar: getUserAvatar({ photos: usuario.photos, foto_url: usuario.foto_url, foto: usuario.foto }) };
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initializeAuth = () => {
      const recoveredUser = localStorage.getItem('user');
      const token = localStorage.getItem('token');

      if (recoveredUser && token) {
        try {
          setUser(comAvatar(JSON.parse(recoveredUser)));
        } catch {
          console.error("Erro ao recuperar sessão");
          localStorage.clear();
        }
      }
      setLoading(false);
    };
    initializeAuth();
  }, []);

  // Chat em tempo real: conecta o Socket.IO com o JWT sempre que há sessão
  // (o servidor valida o token no handshake) e desconecta no logout.
  // Sem isso, mensagens enviadas pelo app mobile só apareciam após recarregar.
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (user && token && token !== OFFLINE_ADMIN_TOKEN) {
      connectSocket(token);
    } else {
      disconnectSocket();
    }
  }, [user]);

  const login = async (email, password) => {
    // REGRA ADMIN OFFLINE
    if (email === 'admin@openest.com' && password === '123456') {
      const adminUser = { id: 999, name: 'Eduardo Admin', email: 'admin@openest.com', role: 'admin' };
      const adminToken = 'fake-jwt-token-admin';
      localStorage.setItem('user', JSON.stringify(adminUser));
      localStorage.setItem('token', adminToken);
      setUser(adminUser);
      return;
    }

    const response = await api.post('/users/login', { email, password });
    const { user: loggedUser, token } = response.data;
    const sessao = comAvatar(loggedUser);
    localStorage.setItem('user', JSON.stringify(sessao));
    localStorage.setItem('token', token);
    setUser(sessao);
  };

  // Cadastro. A API cria a conta só com nome, e-mail e senha; o resto do
  // perfil (data, bio, status, foto) vai em `afterCreate`, que roda já com o
  // token salvo e ANTES de a sessão abrir, para a Descoberta carregar o
  // perfil completo. Se completar falhar, a conta continua criada e quem
  // chamou recebe profileCompleted = false (para levar a pessoa ao perfil).
  const register = async (userData, { afterCreate } = {}) => {
    const response = await api.post('/users/register', userData);
    const { user: registeredUser, token } = response.data;

    localStorage.setItem('token', token);
    let profileCompleted = true;
    // O que afterCreate salvar (bio, foto_url, photos...) entra no usuário
    // logado — sem isso a foto do cadastro só aparecia depois de um F5.
    let completo = {};
    if (afterCreate) {
      try {
        completo = (await afterCreate(registeredUser)) || {};
      } catch (err) {
        profileCompleted = false;
        completo = err?.salvoParcial || {};
        console.error('Cadastro: conta criada, mas o perfil ficou incompleto:', err?.response?.status, err?.response?.data);
      }
    }

    const finalUser = comAvatar({ ...registeredUser, ...completo });
    localStorage.setItem('user', JSON.stringify(finalUser));
    setUser(finalUser);
    return { user: finalUser, profileCompleted };
  };

  // Atualiza campos do usuário logado (ex.: foto_url/photos após mudar a
  // galeria) para a barra lateral refletir na hora, sem F5.
  // Updater PURO: a gravação no localStorage fica no efeito logo abaixo.
  const updateUser = useCallback((partial) => {
    setUser((atual) => (atual ? comAvatar({ ...atual, ...partial }) : atual));
  }, []);

  // Sessão alterada (updateUser, login...) → salva no localStorage. Antes a
  // gravação ficava DENTRO do updater do setUser, que o React roda durante a
  // renderização (e duas vezes no StrictMode). Sem usuário não grava nada.
  useEffect(() => {
    if (!user) return;
    try {
      localStorage.setItem('user', JSON.stringify(user));
    } catch {
      // armazenamento indisponível: fica só em memória
    }
  }, [user]);

  // Foto do usuário logado: o login devolvia só { id, name, email } e a sessão
  // ficava sem foto_url/photos (o "É um Match!" caía nas iniciais). Ao abrir a
  // sessão (login, cadastro ou F5) busca o perfil e completa as fotos.
  const perfilSincronizado = useRef(null);
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!user?.id || !token || token === OFFLINE_ADMIN_TOKEN) return;
    if (perfilSincronizado.current === user.id) return;
    perfilSincronizado.current = user.id;
    api.get('/users/perfil')
      .then(({ data }) => {
        if (!data) return;
        const photos = Array.isArray(data.photos) ? data.photos.filter(Boolean) : [];
        updateUser({ name: data.name || undefined, foto_url: data.foto_url || photos[0] || null, photos });
      })
      .catch((err) => {
        perfilSincronizado.current = null; // tenta de novo na próxima abertura
        console.warn('Não foi possível sincronizar a foto do perfil:', err?.response?.status || err?.message);
      });
  }, [user?.id, updateUser]);

  const logout = () => {
    perfilSincronizado.current = null;
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    setUser(null);
  };

  // Token vencido, inválido ou conta banida (401 em qualquer chamada): sai da
  // sessão e abre o login com o aviso. Recarrega a página de propósito: zera o
  // socket, os timers e o estado de todas as telas (nada fica "carregando").
  useEffect(() => {
    definirAoExpirarSessao((motivo) => {
      perfilSincronizado.current = null;
      localStorage.removeItem('user');
      localStorage.removeItem('token');
      disconnectSocket();
      try {
        sessionStorage.setItem(AVISO_SESSAO_KEY, motivo);
      } catch {
        // sem sessionStorage: abre o login sem o aviso
      }
      window.location.replace('/login');
    });
    return () => definirAoExpirarSessao(null);
  }, []);

  return (
    // AQUI ESTÁ O SEGREDO: O 'register' agora foi adicionado à lista de valores!
    <AuthContext.Provider value={{ authenticated: !!user, user, loading, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};
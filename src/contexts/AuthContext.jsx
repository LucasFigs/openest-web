import React, { createContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';

// Token do admin offline (não existe no backend): não abre socket com ele.
const OFFLINE_ADMIN_TOKEN = 'fake-jwt-token-admin';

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
          setUser(JSON.parse(recoveredUser));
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
    localStorage.setItem('user', JSON.stringify(loggedUser));
    localStorage.setItem('token', token);
    setUser(loggedUser);


    localStorage.setItem('user', JSON.stringify(loggedUser));
    localStorage.setItem('token', token);
    setUser(loggedUser);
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

    const finalUser = { ...registeredUser, ...completo };
    localStorage.setItem('user', JSON.stringify(finalUser));
    setUser(finalUser);
    return { user: finalUser, profileCompleted };
  };

  // Atualiza campos do usuário logado (ex.: foto_url/photos após mudar a
  // galeria) para a barra lateral refletir na hora, sem F5.
  const updateUser = useCallback((partial) => {
    setUser((atual) => {
      if (!atual) return atual;
      const next = { ...atual, ...partial };
      try {
        localStorage.setItem('user', JSON.stringify(next));
      } catch {
        // armazenamento indisponível: fica só em memória
      }
      return next;
    });
  }, []);

  const logout = () => {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    // AQUI ESTÁ O SEGREDO: O 'register' agora foi adicionado à lista de valores!
    <AuthContext.Provider value={{ authenticated: !!user, user, loading, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};
import React, { useContext } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthContext } from './contexts/AuthContext';
import { Toaster } from 'react-hot-toast'; 

// Componentes Universais
import Loading from './components/Loading/Loading';
import NotificationListener from './components/NotificationListener/NotificationListener';
import ServerStatusBanner from './components/ServerStatusBanner/ServerStatusBanner';

// Páginas
import Welcome from "./pages/welcome/Welcome";
import Login from "./pages/login/Login";
import Register from "./pages/Register/index"; 
import Recovery from "./pages/recovery/Recovery"; 
import Discovery from './pages/Discovery/Discovery';
import EditProfile from './pages/EditProfile/EditProfile';
import Settings from './pages/Settings/Settings';
import Chat from './pages/Chat/Chat';
import Admin from './pages/Admin/Admin'; 
import TermsOfUse from './pages/Legal/TermsOfUse';
import PrivacyPolicy from './pages/Legal/PrivacyPolicy';
import Events from './pages/Events/Events';
import Communities from './pages/Communities/Communities';
import Likes from './pages/Likes/Likes';
import { traduzirRotaLegada } from './pages/Communities/communityRoutes';

// URLs antigas das Comunidades (/comunidades/...) levam para /communities/...
function RedirectComunidades() {
  const { pathname, search } = useLocation();
  return <Navigate to={traduzirRotaLegada(pathname, search)} replace />;
}

import './App.css';

function App() {
  const { authenticated, user, loading } = useContext(AuthContext);

  if (loading) {
    return <Loading />;
  }

  return (
    <Router>
      <div className="App">
        {/* Task #40: Notificações globais */}
        <Toaster 
          position="top-right" 
          toastOptions={{
            duration: 5000,
            style: {
              background: 'transparent',
              boxShadow: 'none',
              border: 'none',
              padding: 0,
            }
          }}
        />

        {/* Aviso discreto quando o backend (notebook/túnel) está fora do ar */}
        <ServerStatusBanner />

        {/* Front-1 — toast de nova mensagem/match (só logado) */}
        {authenticated && <NotificationListener />}

        <Routes>
          {/* TASK #43: ROTAS PÚBLICAS UNIVERSAIS */}
          <Route path="/termos-de-uso" element={<TermsOfUse />} />
          <Route path="/politica-de-privacidade" element={<PrivacyPolicy />} />

          {!authenticated ? (
            /* BLOCO: NÃO LOGADO */
            <>
              <Route path="/welcome" element={<Welcome />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/recovery" element={<Recovery />} />
              <Route path="*" element={<Navigate to="/welcome" />} />
            </>
          ) : (
            /* BLOCO: AUTENTICADO */
            <>
              <Route 
                path="/" 
                element={<Navigate to={user?.role === 'admin' ? "/admin" : "/discovery"} />} 
              />
              
              <Route path="/discovery" element={<Discovery />} />
              <Route path="/chat/:conversationId?" element={<Chat />} />
              <Route path="/edit-profile" element={<EditProfile />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/events" element={<Events />} />
              {/* Comunidades: lista · hub · grupo · eventos (ver communityRoutes.js) */}
              <Route path="/communities/:communityId?/:section?/:groupId?" element={<Communities />} />
              <Route path="/comunidades/*" element={<RedirectComunidades />} />
              <Route path="/likes" element={<Likes />} />

              <Route 
                path="/admin" 
                element={user?.role === 'admin' ? <Admin /> : <Navigate to="/discovery" /> } 
              />

              <Route 
                path="*" 
                element={<Navigate to={user?.role === 'admin' ? "/admin" : "/discovery"} />} 
              />
            </>
          )}
        </Routes>
      </div>
    </Router>
  );
}

export default App;
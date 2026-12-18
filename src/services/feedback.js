// Avisos no tema do app (substituem window.alert):
//   avisar.sucesso('Perfil atualizado!')   avisar.erro('Não foi possível…')
//   avisar.info('…')
// Usa o <Toaster> do App (react-hot-toast) com um cartão próprio, porque o
// Toaster global é transparente (feito para os avisos de mensagem/match).
import { createElement } from 'react';
import toast from 'react-hot-toast';
import FeedbackToast from '../components/Feedback/FeedbackToast';

const DURACAO = { sucesso: 3500, erro: 5000, info: 4000 };

function mostrar(tipo, texto) {
  if (!texto) return null;
  return toast.custom(
    (t) => createElement(FeedbackToast, { tipo, texto, visivel: t.visible, onClose: () => toast.dismiss(t.id) }),
    { duration: DURACAO[tipo] },
  );
}

export const avisar = {
  sucesso: (texto) => mostrar('sucesso', texto),
  erro: (texto) => mostrar('erro', texto),
  info: (texto) => mostrar('info', texto),
};

// Mensagem amigável da API (ou a padrão).
export const mensagemDaApi = (err, padrao = 'Não foi possível concluir agora.') =>
  err?.response?.data?.error || err?.response?.data?.message || padrao;

export default avisar;

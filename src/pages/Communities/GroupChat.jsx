// Chat de um subgrupo da comunidade (Avisos, Geral, Casais…), em tempo real.
// Visual do chat do Openest (balões, citação, foto, visualização única) +
// nome do remetente com o selo do perfil (Casal / Individual) nas mensagens
// recebidas. No canal de Avisos, quem não é admin vê um aviso no lugar da
// barra de digitação (o servidor também bloqueia o envio). Clicar no nome do
// grupo (cabeçalho) abre os membros do grupo, como no WhatsApp; clicar num
// membro abre o perfil com Stories e Curtir / Dar Match.
import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Ban, Camera, CheckCircle2, ChevronDown, Copy, Eye, EyeOff, Heart, Image as ImageIcon, Loader2, Megaphone, MessageCircle, Plus, Reply, Send, UserRound, Users, X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import MemberProfileModal from '../../components/MemberProfile/MemberProfileModal';
import MatchCelebrationModal from '../../components/MatchCelebration/MatchCelebrationModal';
import likesService, { enviarCurtida, mensagemDeErro as erroDaCurtida } from '../../services/likesService';
import { AuthContext } from '../../contexts/AuthContext';
import socket from '../../services/socket';
import communityService, { mensagemDeErro } from '../../services/communityService';
import { formatHora, mesmoDia, rotuloDoDia } from '../Chat/components/chatUtils';
import Sheet from '../Chat/components/Sheet';
import ImagePreviewModal from '../Chat/components/ImagePreviewModal';
import { ViewOnceCard, ViewOnceViewer } from '../Chat/components/ViewOnce';
import { ProfileBadge } from './communityBits';
import { GroupMembersModal } from './CommunityModals';
import { corDoRemetente, membros } from './communityUtils';

const GRUPO_MS = 5 * 60 * 1000;
const ICONE_CITACAO = { image: ImageIcon, view_once: Eye };

const textoCitacao = (c) => {
  if (!c) return '';
  if (c.type === 'view_once') return 'Foto de visualização única';
  if (c.type === 'image') return c.content || 'Foto';
  return c.content || '';
};

export default function GroupChat({ communityId, groupId, community, onBack, onAviso }) {
  const { user } = useContext(AuthContext);
  const meuId = user?.id ? String(user.id) : '';
  const [estado, setEstado] = useState({ loading: true, erro: null });
  const [grupo, setGrupo] = useState(null);
  const [podeEnviar, setPodeEnviar] = useState(false);
  const [mensagens, setMensagens] = useState([]);
  const [pagina, setPagina] = useState({ atual: 1, temMais: false, carregando: false });
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [respondendo, setRespondendo] = useState(null);
  const [acoes, setAcoes] = useState(null);
  // Autor da mensagem: perfil aberto e relação comigo por pessoa.
  const [perfilAutor, setPerfilAutor] = useState(null);
  const [relacoes, setRelacoes] = useState({}); // { [userId]: { relationshipWithMe, conversationId } }
  const [matchCom, setMatchCom] = useState(null); // { name, avatar, conversationId } → "É um Match!"
  const [membrosAbertos, setMembrosAbertos] = useState(false); // modal "Membros do grupo"
  const navigate = useNavigate();
  const [anexoAberto, setAnexoAberto] = useState(false);
  const [arquivo, setArquivo] = useState(null);
  const [visor, setVisor] = useState(null);
  const [abrindo, setAbrindo] = useState(null);
  const [destaque, setDestaque] = useState(null);
  const listaRef = useRef(null);
  const fimRef = useRef(null);
  const textoRef = useRef(null);
  const galeriaRef = useRef(null);
  const cameraRef = useRef(null);
  const pertoDoFim = useRef(true);
  const alturaAntes = useRef(0);

  // Histórico (mais recentes primeiro na API → invertido para exibir).
  useEffect(() => {
    let ativo = true;
    communityService.messages(communityId, groupId, 1)
      .then((r) => {
        if (!ativo) return;
        setGrupo(r.group);
        setPodeEnviar(!!r.can_send);
        setMensagens([...r.messages].reverse());
        setPagina({ atual: 1, temMais: !!r.pagination?.hasNext, carregando: false });
        setEstado({ loading: false, erro: null });
      })
      .catch((err) => { if (ativo) setEstado({ loading: false, erro: mensagemDeErro(err, 'Não foi possível abrir este grupo.') }); });
    return () => { ativo = false; };
  }, [communityId, groupId]);

  // Tempo real: sala do subgrupo (e de novo a cada reconexão).
  useEffect(() => {
    let ativo = true;
    const entrar = () => socket.emit('join_community_group', Number(groupId), (ack) => {
      if (ativo && ack?.ok) setPodeEnviar(!!ack.can_send);
    });
    const onNova = (msg) => {
      if (String(msg?.group_id) !== String(groupId)) return;
      setMensagens((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (String(msg.sender_id) !== meuId) communityService.markRead(communityId, groupId).catch(() => {});
    };
    if (socket.connected) entrar();
    socket.on('connect', entrar);
    socket.on('new_community_message', onNova);
    return () => {
      ativo = false;
      socket.off('connect', entrar);
      socket.off('new_community_message', onNova);
      socket.emit('leave_community_group', Number(groupId));
    };
  }, [communityId, groupId, meuId]);

  // Rolagem: abre no fim; mensagem nova só puxa se a pessoa já está no fim
  // (ou se foi ela quem enviou). Carregar anteriores mantém a posição.
  useLayoutEffect(() => {
    const el = listaRef.current;
    if (!el) return;
    if (alturaAntes.current) {
      el.scrollTop = el.scrollHeight - alturaAntes.current;
      alturaAntes.current = 0;
      return;
    }
    const ultima = mensagens[mensagens.length - 1];
    if (pertoDoFim.current || String(ultima?.sender_id) === meuId) {
      fimRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [mensagens, meuId]);

  useLayoutEffect(() => {
    const el = textoRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [texto]);

  const aoRolar = (e) => {
    const el = e.currentTarget;
    pertoDoFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const carregarAnteriores = async () => {
    if (pagina.carregando || !pagina.temMais) return;
    setPagina((p) => ({ ...p, carregando: true }));
    try {
      const r = await communityService.messages(communityId, groupId, pagina.atual + 1);
      alturaAntes.current = listaRef.current?.scrollHeight || 0;
      setMensagens((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        return [...[...r.messages].reverse().filter((m) => !ids.has(m.id)), ...prev];
      });
      setPagina({ atual: pagina.atual + 1, temMais: !!r.pagination?.hasNext, carregando: false });
    } catch (err) {
      onAviso?.(mensagemDeErro(err));
      setPagina((p) => ({ ...p, carregando: false }));
    }
  };

  const adicionar = (msg) => setMensagens((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));

  const enviarTexto = async () => {
    const conteudo = texto.trim();
    if (!conteudo || enviando) return;
    setEnviando(true);
    try {
      const msg = await communityService.sendText(communityId, groupId, conteudo, respondendo?.id ?? null);
      adicionar(msg);
      setTexto('');
      setRespondendo(null);
      pertoDoFim.current = true;
    } catch (err) {
      if (err?.response?.status === 403) setPodeEnviar(false);
      onAviso?.(mensagemDeErro(err, 'Não foi possível enviar a mensagem.'));
    } finally {
      setEnviando(false);
      textoRef.current?.focus();
    }
  };

  const enviarFoto = async ({ caption, viewOnce }) => {
    const file = arquivo;
    setArquivo(null);
    if (!file) return;
    onAviso?.('Enviando foto…');
    try {
      const msg = await communityService.sendImage(communityId, groupId, file, { caption, viewOnce, replyToId: respondendo?.id ?? null });
      adicionar(msg);
      setRespondendo(null);
      pertoDoFim.current = true;
    } catch (err) {
      onAviso?.(mensagemDeErro(err, 'Não foi possível enviar a foto.'));
    }
  };

  const escolherArquivo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) setArquivo(file);
  };

  const abrirUnica = async (msg) => {
    if (abrindo) return;
    setAbrindo(msg.id);
    try {
      const r = await communityService.openViewOnce(communityId, msg.id);
      setVisor({ url: r.url, caption: r.caption });
      setMensagens((prev) => prev.map((m) => (m.id === msg.id ? { ...m, is_opened: true } : m)));
    } catch (err) {
      if (err?.response?.status === 410) {
        setMensagens((prev) => prev.map((m) => (m.id === msg.id ? { ...m, is_opened: true } : m)));
      }
      onAviso?.(mensagemDeErro(err, 'Não foi possível abrir a foto.'));
    } finally {
      setAbrindo(null);
    }
  };

  const irPara = (id) => {
    const el = listaRef.current?.querySelector(`[data-msg-id="${id}"]`);
    if (!el) return onAviso?.('A mensagem original não está carregada.');
    pertoDoFim.current = false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setDestaque(id);
    window.setTimeout(() => setDestaque(null), 1600);
    return undefined;
  };

  const ehAvisos = !!grupo?.is_announcement;
  const nomeAutor = (m) => (String(m.sender_id) === meuId ? 'Você' : m.sender?.name || 'Alguém');

  const guardarRelacao = (id, relacao) => setRelacoes((r) => ({ ...r, [String(id)]: relacao }));

  // Abre o menu e, se a mensagem é de outra pessoa, descobre a relação com ela.
  const abrirAcoes = (msg) => {
    setAcoes(msg);
    const id = msg?.sender_id != null ? String(msg.sender_id) : '';
    if (!id || id === meuId || msg.type === 'system' || relacoes[id]) return;
    likesService.profile(id)
      .then((p) => guardarRelacao(id, { relationshipWithMe: p?.relationshipWithMe || 'none', conversationId: p?.conversationId ?? null }))
      .catch(() => {});
  };

  const curtirAutor = async (msg) => {
    const nome = msg.sender?.name || 'A pessoa';
    try {
      const nova = await enviarCurtida(String(msg.sender_id), { communityId });
      guardarRelacao(msg.sender_id, nova);
      if (nova.relationshipWithMe === 'matched') setMatchCom({ name: nome, avatar: msg.sender?.avatar || null, conversationId: nova.conversationId });
      else onAviso?.(`Curtida enviada! ${nome} será notificado(a).`);
    } catch (err) {
      onAviso?.(erroDaCurtida(err));
    }
  };

  const opcoesDoAutor = (msg) => {
    const id = msg?.sender_id != null ? String(msg.sender_id) : '';
    if (!id || id === meuId || msg.type === 'system') return [];
    const nome = msg.sender?.name || 'Alguém';
    const rel = relacoes[id];
    const verPerfil = { key: 'profile', label: 'Ver perfil', description: nome, Icon: UserRound, onSelect: () => setPerfilAutor({ id, name: nome }) };
    if (rel?.relationshipWithMe === 'matched') {
      return [verPerfil, { key: 'private', label: 'Mensagem privada', Icon: MessageCircle, onSelect: () => navigate(`/chat/${rel.conversationId}`) }];
    }
    if (rel?.relationshipWithMe === 'liked_by_me') {
      return [verPerfil, { key: 'liked', label: 'Curtida enviada', description: `Aguardando ${nome} curtir de volta`, Icon: CheckCircle2, onSelect: () => onAviso?.(`Você já curtiu ${nome}.`) }];
    }
    const deVolta = rel?.relationshipWithMe === 'liked_me';
    return [verPerfil, {
      key: 'like',
      label: deVolta ? 'Curtir de volta (Dar Match)' : 'Curtir / Dar Match',
      description: deVolta ? `${nome} curtiu você` : undefined,
      Icon: Heart,
      onSelect: () => curtirAutor(msg),
    }];
  };

  const opcoesDaMensagem = acoes ? [
    { key: 'reply', label: 'Responder', Icon: Reply, onSelect: () => { setRespondendo(acoes); textoRef.current?.focus(); } },
    ...(acoes.type === 'text' ? [{
      key: 'copy', label: 'Copiar', Icon: Copy,
      onSelect: () => navigator.clipboard?.writeText(acoes.content || '').then(() => onAviso?.('Mensagem copiada')),
    }] : []),
    ...opcoesDoAutor(acoes),
  ] : [];

  const renderMensagem = (msg, i) => {
    const anterior = mensagens[i - 1];
    const novoDia = !anterior || !mesmoDia(msg.created_at, anterior.created_at);
    const separador = novoDia && msg.created_at
      ? <div className="day-chip" role="separator"><span>{rotuloDoDia(msg.created_at)}</span></div>
      : null;

    if (msg.type === 'system') {
      return (
        <React.Fragment key={msg.id}>
          {separador}
          <div className="community-system-msg" data-msg-id={msg.id}><span>{msg.content}</span></div>
        </React.Fragment>
      );
    }

    const minha = String(msg.sender_id) === meuId;
    const agrupada = !novoDia && anterior && anterior.type !== 'system' && anterior.sender_id === msg.sender_id
      && Math.abs(new Date(msg.created_at) - new Date(anterior.created_at)) <= GRUPO_MS;
    const imagem = msg.type === 'image';
    const meta = (
      <span className="bubble__meta">
        <span className="bubble__time">{formatHora(msg.created_at)}</span>
      </span>
    );
    const IconeCitacao = msg.reply_to ? ICONE_CITACAO[msg.reply_to.type] : null;

    return (
      <React.Fragment key={msg.id}>
        {separador}
        <div className={`msg-row ${minha ? 'is-mine' : 'is-theirs'} ${agrupada ? 'is-grouped' : ''} ${destaque === msg.id ? 'is-highlighted' : ''}`} data-msg-id={msg.id}>
          <div
            className={`bubble ${minha ? 'bubble--sent' : 'bubble--received'} ${agrupada ? '' : 'has-tail'} ${imagem ? 'bubble--media' : ''}`}
            onContextMenu={(e) => { e.preventDefault(); abrirAcoes(msg); }}
          >
            {!minha && !agrupada ? (
              <span className="bubble__sender">
                <span style={{ color: corDoRemetente(msg.sender_id) }}>{msg.sender?.name || 'Alguém'}</span>
                <ProfileBadge label={msg.sender?.relationship_label} />
              </span>
            ) : null}
            {msg.reply_to ? (
              <button type="button" className="bubble__quote" onClick={() => irPara(msg.reply_to.id)} aria-label="Ir para a mensagem citada">
                <strong>{String(msg.reply_to.sender_id) === meuId ? 'Você' : msg.reply_to.sender_name || 'Alguém'}</strong>
                <span className="bubble__quote-text">
                  {IconeCitacao ? <IconeCitacao size={13} aria-hidden="true" /> : null}
                  <span>{textoCitacao(msg.reply_to)}</span>
                </span>
              </button>
            ) : null}
            {msg.type === 'view_once' ? (
              <span className="bubble__inline">
                <ViewOnceCard message={msg} mine={minha} opening={abrindo === msg.id} onOpen={abrirUnica} />
                {meta}
              </span>
            ) : imagem ? (
              <>
                <span className="bubble__media">
                  <img src={msg.media_url} alt={msg.caption ? `Foto: ${msg.caption}` : 'Foto enviada no grupo'} onClick={() => window.open(msg.media_url, '_blank', 'noopener')} />
                  {!msg.caption ? <span className="bubble__meta bubble__meta--overlay">{formatHora(msg.created_at)}</span> : null}
                </span>
                {msg.caption ? <span className="bubble__inline bubble__caption"><span className="bubble__text">{msg.caption}</span>{meta}</span> : null}
              </>
            ) : (
              <span className="bubble__inline">
                <span className="bubble__text">{msg.content}</span>
                {meta}
              </span>
            )}
            <button type="button" className="bubble__menu" onClick={() => abrirAcoes(msg)} aria-label="Ações da mensagem">
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </React.Fragment>
    );
  };

  const IconeGrupo = ehAvisos ? Megaphone : Users;
  // Legenda do cabeçalho: quantos membros e a dica de que dá para clicar.
  const totalMembros = typeof grupo?.member_count === 'number' ? grupo.member_count : null;
  const legenda = [ehAvisos ? 'Só admins enviam' : null, totalMembros != null ? membros(totalMembros) : null, 'Clique para ver membros']
    .filter(Boolean).join(' · ');

  return (
    <section className="community-chat" aria-label={grupo ? `Grupo ${grupo.name}` : 'Grupo'} data-testid="community-group-chat">
      <header className="chat-header community-chat__header">
        <button type="button" className="icon-btn community-back" onClick={onBack} aria-label="Voltar para a comunidade">
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        {/* Avatar + nome do grupo: clique abre os membros (estilo WhatsApp). */}
        <button
          type="button"
          className="chat-header__contact community-chat__title"
          onClick={() => setMembrosAbertos(true)}
          disabled={!grupo}
          aria-label={`${grupo?.name || 'Grupo'}: ver membros do grupo`}
          title={community?.name ? `${community.name} · Clique para ver membros` : 'Clique para ver membros'}
          data-testid="community-chat-title"
        >
          <span className={`community-group-icon ${ehAvisos ? 'is-announcement' : ''}`} aria-hidden="true">
            <IconeGrupo size={18} />
          </span>
          <span className="chat-header__info">
            <span className="chat-header__name">{grupo?.name || 'Grupo'}</span>
            <span className="chat-header__status" data-testid="community-chat-subtitle">{legenda}</span>
          </span>
        </button>
      </header>

      <div className="community-chat__messages" ref={listaRef} onScroll={aoRolar} data-testid="community-messages">
        {estado.loading ? <p className="community-chat__state"><Loader2 size={18} className="spin" aria-hidden="true" /> Carregando…</p> : null}
        {estado.erro ? <p className="community-chat__state" role="alert">{estado.erro}</p> : null}
        {pagina.temMais ? (
          <button type="button" className="community-load-more" onClick={carregarAnteriores} disabled={pagina.carregando}>
            {pagina.carregando ? 'Carregando…' : 'Carregar mensagens anteriores'}
          </button>
        ) : null}
        {!estado.loading && !estado.erro && mensagens.length === 0 ? (
          <p className="community-chat__state">{ehAvisos ? 'Nenhum aviso ainda.' : 'Nenhuma mensagem ainda. Puxe o assunto!'}</p>
        ) : null}
        {mensagens.map(renderMensagem)}
        <div ref={fimRef} />
      </div>

      {estado.erro ? null : podeEnviar ? (
        <footer className="composer">
          {respondendo ? (
            <div className="composer__reply" role="status" aria-label="Respondendo mensagem">
              <span className="composer__reply-content">
                <strong>{nomeAutor(respondendo)}</strong>
                <span className="composer__reply-text"><span>{textoCitacao(respondendo)}</span></span>
              </span>
              <button type="button" className="icon-btn icon-btn--sm" onClick={() => setRespondendo(null)} aria-label="Cancelar resposta">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ) : null}
          <form className="composer__row" onSubmit={(e) => { e.preventDefault(); enviarTexto(); }}>
            <button type="button" className="icon-btn composer__plus" onClick={() => setAnexoAberto(true)} aria-label="Enviar foto">
              <Plus size={22} aria-hidden="true" />
            </button>
            <div className="composer__pill">
              <textarea
                ref={textoRef}
                rows={1}
                placeholder={ehAvisos ? 'Escreva um aviso' : 'Mensagem'}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    enviarTexto();
                  }
                }}
                aria-label="Mensagem"
              />
              {!texto ? (
                <button type="button" className="icon-btn icon-btn--muted" onClick={() => cameraRef.current?.click()} aria-label="Tirar foto com a câmera">
                  <Camera size={20} aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <button type="submit" className="composer__send" disabled={!texto.trim() || enviando} aria-label="Enviar mensagem">
              <Send size={19} aria-hidden="true" />
            </button>
          </form>
          <input ref={galeriaRef} type="file" accept="image/*" hidden onChange={escolherArquivo} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={escolherArquivo} />
        </footer>
      ) : grupo ? (
        <footer className="community-readonly-bar" data-testid="announcement-readonly">
          <Ban size={16} aria-hidden="true" />
          <span>Apenas administradores podem enviar mensagens neste canal</span>
        </footer>
      ) : null}

      <Sheet open={!!acoes} onClose={() => setAcoes(null)} title="Mensagem" options={opcoesDaMensagem} testId="community-message-actions" />
      <Sheet
        open={anexoAberto}
        onClose={() => setAnexoAberto(false)}
        title="Enviar"
        testId="community-attach"
        options={[
          { key: 'gallery', label: 'Fotos', description: 'Escolher uma imagem', Icon: ImageIcon, onSelect: () => galeriaRef.current?.click() },
          { key: 'camera', label: 'Câmera', description: 'Tirar uma foto agora', Icon: Camera, onSelect: () => cameraRef.current?.click() },
          { key: 'once', label: 'Visualização única', description: 'Escolha a foto e ligue o "1" antes de enviar', Icon: EyeOff, onSelect: () => galeriaRef.current?.click() },
        ]}
      />
      {arquivo ? <ImagePreviewModal file={arquivo} onClose={() => setArquivo(null)} onSend={enviarFoto} /> : null}
      {visor ? <ViewOnceViewer url={visor.url} caption={visor.caption} onClose={() => setVisor(null)} /> : null}
      <MemberProfileModal
        open={!!perfilAutor}
        userId={perfilAutor?.id}
        name={perfilAutor?.name}
        communityId={communityId}
        communityName={community?.name}
        onClose={() => setPerfilAutor(null)}
        onRelationChange={guardarRelacao}
      />
      <MatchCelebrationModal
        open={!!matchCom}
        other={matchCom || undefined}
        onOpenChat={matchCom?.conversationId != null ? () => navigate(`/chat/${matchCom.conversationId}`) : undefined}
        onClose={() => setMatchCom(null)}
      />
      <GroupMembersModal
        open={membrosAbertos}
        community={community || { id: communityId }}
        group={grupo}
        onClose={() => setMembrosAbertos(false)}
      />
    </section>
  );
}

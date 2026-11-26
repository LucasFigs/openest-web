// Comunidades (web), no padrão do WhatsApp:
//   /communities                          lista (suas + descobrir) | apresentação
//   /communities/:id                      hub da comunidade        | escolha um grupo
//   /communities/:id/groups/:groupId      hub                      | chat do grupo
//   /communities/:id/events               hub                      | eventos
// (caminhos em communityRoutes.js; as URLs antigas /comunidades/... redirecionam)
// Em telas estreitas, uma coluna por vez (o detalhe aparece por cima).
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, CalendarDays, ChevronRight, Clock, EllipsisVertical, Loader2, LogOut, Megaphone, MessageCircle, Plus, Search, Trash2,
  UserCheck, UserPlus, Users, UsersRound,
} from 'lucide-react';
import AppSidebar from '../../components/AppSidebar/AppSidebar';
import { AuthContext } from '../../contexts/AuthContext';
import socket from '../../services/socket';
import communityService, { CATEGORIES, mensagemDeErro } from '../../services/communityService';
import { formatHoraLista } from '../Chat/components/chatUtils';
import Sheet from '../Chat/components/Sheet';
import ConfirmDialog from '../Chat/components/ConfirmDialog';
import { CommunityAvatar, PrivacyChip } from './communityBits';
import { formatarDataEvento, participantes, previaDaUltima } from './communityUtils';
import { AddMatchesModal, CreateCommunityModal, CreateGroupModal, MembersModal } from './CommunityModals';
import GroupChat from './GroupChat';
import CommunityEvents from './CommunityEvents';
import {
  SECAO_EVENTOS, SECAO_GRUPOS, rotaComunidade, rotaComunidades, rotaEventos, rotaGrupo,
} from './communityRoutes';
import './Communities.css';

const normalizar = (t = '') => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function Unread({ n }) {
  if (!n) return null;
  return <span className="community-unread" aria-label={`${n} não lidas`}>{n > 99 ? '99+' : n}</span>;
}

// ── Lista: suas comunidades + descobrir ───────────────────────────────────
function CommunityList({ onCreate, onAviso }) {
  const navigate = useNavigate();
  const [categoria, setCategoria] = useState('');
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [estado, setEstado] = useState({ loading: true, mine: [], pending: [], discover: [] });
  const [versao, setVersao] = useState(0);
  const [entrando, setEntrando] = useState(null);

  useEffect(() => {
    const t = window.setTimeout(() => setTermo(busca.trim()), 300);
    return () => window.clearTimeout(t);
  }, [busca]);

  useEffect(() => {
    let ativo = true;
    communityService.list({ category: categoria || undefined, q: termo || undefined })
      .then((r) => { if (ativo) setEstado({ loading: false, mine: r.mine || [], pending: r.pending || [], discover: r.discover || [] }); })
      .catch((err) => { if (ativo) { setEstado((e) => ({ ...e, loading: false })); onAviso(mensagemDeErro(err, 'Não foi possível carregar as comunidades.')); } });
    return () => { ativo = false; };
  }, [categoria, termo, versao, onAviso]);

  // Fui adicionado a uma comunidade / pedido aprovado: a lista atualiza.
  useEffect(() => {
    const recarregar = () => setVersao((v) => v + 1);
    socket.on('community_added', recarregar);
    return () => socket.off('community_added', recarregar);
  }, []);

  const minhas = useMemo(() => {
    const t = normalizar(termo);
    return t ? estado.mine.filter((c) => normalizar(c.name).includes(t)) : estado.mine;
  }, [estado.mine, termo]);

  const entrar = async (c) => {
    setEntrando(c.id);
    try {
      const r = await communityService.join(c.id);
      if (r.status === 'active') navigate(rotaComunidade(c.id));
      else {
        onAviso('Pedido enviado. Um administrador vai analisar.');
        setVersao((v) => v + 1);
      }
    } catch (err) {
      onAviso(mensagemDeErro(err));
    } finally {
      setEntrando(null);
    }
  };

  return (
    <div className="community-list" data-testid="community-list">
      <header className="community-list__header">
        <h1>Comunidades</h1>
        <button type="button" className="community-btn community-btn--primary community-btn--sm" onClick={onCreate} data-testid="new-community">
          <Plus size={16} aria-hidden="true" /> Nova comunidade
        </button>
      </header>
      <label className="community-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" placeholder="Buscar comunidades" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar comunidades" />
      </label>

      <div className="community-list__scroll">
        <h2 className="community-section-title">Suas comunidades</h2>
        {estado.loading && !estado.mine.length ? (
          <p className="community-empty"><Loader2 size={16} className="spin" aria-hidden="true" /> Carregando…</p>
        ) : minhas.length ? (
          <ul className="community-rows">
            {minhas.map((c) => (
              <li key={c.id}>
                <button type="button" className="community-row" onClick={() => navigate(rotaComunidade(c.id))} data-testid={`my-community-${c.id}`}>
                  <CommunityAvatar src={c.avatar_url} name={c.name} size={48} />
                  <span className="community-row__texts">
                    <strong>{c.name}</strong>
                    <span>{c.last_message ? `${c.last_message.group_name} · ${previaDaUltima(c.last_message)}` : participantes(c.member_count)}</span>
                  </span>
                  <span className="community-row__side">
                    {c.last_activity_at ? <small>{formatHoraLista(c.last_activity_at)}</small> : null}
                    <Unread n={c.unread} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="community-empty community-empty--card">
            <UsersRound size={22} aria-hidden="true" />
            <p>{termo ? 'Nenhuma comunidade sua com esse nome.' : 'Você ainda não participa de nenhuma comunidade. Crie uma e chame seus Matches!'}</p>
          </div>
        )}

        {estado.pending.length ? (
          <>
            <h2 className="community-section-title">Pedidos enviados</h2>
            <ul className="community-rows">
              {estado.pending.map((c) => (
                <li key={c.id} className="community-row community-row--static">
                  <CommunityAvatar src={c.avatar_url} name={c.name} size={44} />
                  <span className="community-row__texts"><strong>{c.name}</strong><span>Aguardando aprovação</span></span>
                  <Clock size={16} aria-hidden="true" className="community-row__muted" />
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <h2 className="community-section-title">Descobrir comunidades</h2>
        <div className="community-chips community-chips--scroll" role="tablist" aria-label="Filtrar por categoria">
          {['', ...CATEGORIES].map((c) => (
            <button key={c || 'todas'} type="button" role="tab" aria-selected={categoria === c} className={`community-filter ${categoria === c ? 'is-active' : ''}`} onClick={() => setCategoria(c)}>
              {c || 'Todas'}
            </button>
          ))}
        </div>
        {estado.discover.length ? (
          <ul className="community-cards">
            {estado.discover.map((c) => (
              <li key={c.id} className="community-card" data-testid={`discover-${c.id}`}>
                <CommunityAvatar src={c.avatar_url} name={c.name} size={52} />
                <div className="community-card__body">
                  <strong>{c.name}</strong>
                  <span className="community-card__meta">
                    <span className="community-chip community-chip--accent">{c.category}</span>
                    <PrivacyChip value={c.privacy} />
                  </span>
                  {c.description ? <p>{c.description}</p> : null}
                  <small><Users size={13} aria-hidden="true" /> {participantes(c.member_count)}</small>
                </div>
                <button type="button" className="community-btn community-btn--sm community-btn--primary" onClick={() => entrar(c)} disabled={entrando === c.id}>
                  {c.privacy === 'approval' ? 'Pedir para entrar' : 'Entrar'}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="community-empty">{estado.loading ? 'Carregando…' : 'Nenhuma comunidade para descobrir com esse filtro.'}</p>
        )}
      </div>
    </div>
  );
}

// ── Hub da comunidade (coluna da esquerda) ────────────────────────────────
function CommunityHub({
  data, loading, erro, groupId, section, onBack, onOpenGroup, onOpenEvents, onAddMatches, onCreateGroup,
  onJoinGroup, onMembers, onJoin, onLeave, onDelete,
}) {
  const [menu, setMenu] = useState(false);

  if (!data) {
    return (
      <div className="community-hub">
        <header className="community-pane-header">
          <button type="button" className="icon-btn" onClick={onBack} aria-label="Voltar para Comunidades"><ArrowLeft size={20} aria-hidden="true" /></button>
          <div className="community-pane-header__titles"><h2>Comunidade</h2></div>
        </header>
        <p className="community-empty">{loading ? 'Carregando…' : erro}</p>
      </div>
    );
  }

  const ativo = data.membership?.status === 'active';
  const avisos = data.announcements;
  const proximo = data.events?.next;
  const opcoesMenu = [
    { key: 'members', label: 'Participantes', description: participantes(data.member_count), Icon: Users, onSelect: onMembers },
    ...(data.can_add_members ? [{ key: 'add', label: 'Adicionar Matches', Icon: UserPlus, onSelect: onAddMatches }] : []),
    { key: 'leave', label: 'Sair da comunidade', Icon: LogOut, destructive: true, onSelect: onLeave },
    ...(data.is_admin ? [{ key: 'delete', label: 'Apagar comunidade', Icon: Trash2, destructive: true, onSelect: onDelete }] : []),
  ];

  return (
    <div className="community-hub" data-testid="community-hub">
      <header className="community-pane-header">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Voltar para Comunidades"><ArrowLeft size={20} aria-hidden="true" /></button>
        <div className="community-pane-header__titles"><h2>Comunidade</h2></div>
        {ativo ? (
          <button type="button" className="icon-btn" onClick={() => setMenu(true)} aria-label="Mais opções da comunidade">
            <EllipsisVertical size={20} aria-hidden="true" />
          </button>
        ) : null}
      </header>

      <div className="community-hub__scroll">
        <section className="community-hero">
          <CommunityAvatar src={data.avatar_url} name={data.name} size={84} />
          <h1>{data.name}</h1>
          <div className="community-hero__chips">
            <span className="community-chip community-chip--accent">{data.category}</span>
            <PrivacyChip value={data.privacy} />
          </div>
          <button type="button" className="community-hero__members" onClick={ativo ? onMembers : undefined} disabled={!ativo}>
            Comunidade · {participantes(data.member_count)}
          </button>
          {data.description ? <p className="community-hero__description">{data.description}</p> : null}
          {ativo && data.can_add_members ? (
            <button type="button" className="community-btn community-btn--primary community-hero__cta" onClick={onAddMatches} data-testid="add-matches">
              <UserPlus size={17} aria-hidden="true" /> Adicionar Matches
            </button>
          ) : null}
          {!ativo ? (
            data.requested ? (
              <p className="community-hero__pending"><Clock size={15} aria-hidden="true" /> Pedido enviado — aguardando aprovação</p>
            ) : data.can_join ? (
              <button type="button" className="community-btn community-btn--primary community-hero__cta" onClick={onJoin} data-testid="join-community">
                {data.privacy === 'approval' ? 'Pedir para entrar' : 'Entrar na comunidade'}
              </button>
            ) : null
          ) : null}
        </section>

        {ativo ? (
          <>
            {data.is_admin && data.pending_requests > 0 ? (
              <button type="button" className="community-row community-row--alert" onClick={onMembers} data-testid="pending-requests">
                <span className="community-row__icon"><UserCheck size={18} aria-hidden="true" /></span>
                <span className="community-row__texts"><strong>Pedidos de entrada</strong><span>{data.pending_requests} aguardando sua aprovação</span></span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            ) : null}

            <button type="button" className={`community-row ${section === SECAO_EVENTOS ? 'is-active' : ''}`} onClick={onOpenEvents} data-testid="community-events-row">
              <span className="community-row__icon is-events"><CalendarDays size={18} aria-hidden="true" /></span>
              <span className="community-row__texts">
                <strong>Eventos</strong>
                <span>{proximo ? `${formatarDataEvento(proximo.event_date)} · ${proximo.title}` : 'Nenhum evento agendado'}</span>
              </span>
              <span className="community-row__side">
                {data.events?.upcoming_count ? <span className="community-row__count">{data.events.upcoming_count}</span> : null}
                <ChevronRight size={18} aria-hidden="true" />
              </span>
            </button>

            {avisos ? (
              <button
                type="button"
                className={`community-row community-row--announcement ${String(groupId) === String(avisos.id) ? 'is-active' : ''}`}
                onClick={() => onOpenGroup(avisos.id)}
                data-testid="community-announcements-row"
              >
                <span className="community-row__icon is-announcement"><Megaphone size={18} aria-hidden="true" /></span>
                <span className="community-row__texts">
                  <strong>Avisos</strong>
                  <span>{previaDaUltima(avisos.last_message) || 'Nenhum aviso ainda'}</span>
                </span>
                <span className="community-row__side">
                  {avisos.last_message ? <small>{formatHoraLista(avisos.last_message.created_at)}</small> : null}
                  <Unread n={avisos.unread} />
                </span>
              </button>
            ) : null}

            <h3 className="community-section-title">Grupos dos quais você participa</h3>
            {data.groups.length ? (
              <ul className="community-rows">
                {data.groups.map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      className={`community-row ${String(groupId) === String(g.id) ? 'is-active' : ''}`}
                      onClick={() => onOpenGroup(g.id)}
                      data-testid={`community-group-${g.id}`}
                    >
                      <span className="community-row__icon"><MessageCircle size={18} aria-hidden="true" /></span>
                      <span className="community-row__texts">
                        <strong>{g.name}</strong>
                        <span>{previaDaUltima(g.last_message) || g.description || 'Sem mensagens ainda'}</span>
                      </span>
                      <span className="community-row__side">
                        {g.last_message ? <small>{formatHoraLista(g.last_message.created_at)}</small> : null}
                        <Unread n={g.unread} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="community-empty">Você não está em nenhum grupo além do Avisos.</p>}

            {data.other_groups.length ? (
              <>
                <h3 className="community-section-title">Outros grupos da comunidade</h3>
                <ul className="community-rows">
                  {data.other_groups.map((g) => (
                    <li key={g.id} className="community-row community-row--static">
                      <span className="community-row__icon"><Users size={18} aria-hidden="true" /></span>
                      <span className="community-row__texts">
                        <strong>{g.name}</strong>
                        <span>{g.description || participantes(g.member_count)}</span>
                      </span>
                      <button type="button" className="community-btn community-btn--sm" onClick={() => onJoinGroup(g)} data-testid={`join-group-${g.id}`}>Entrar</button>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </>
        ) : null}
      </div>

      {ativo && data.is_admin ? (
        <div className="community-hub__footer">
          <button type="button" className="community-btn community-btn--block" onClick={onCreateGroup} data-testid="add-group">
            <Plus size={17} aria-hidden="true" /> Adicionar grupo
          </button>
        </div>
      ) : null}

      <Sheet open={menu} onClose={() => setMenu(false)} title={data.name} options={opcoesMenu} testId="community-menu" />
    </div>
  );
}

// ── Comunidade aberta: hub + painel da direita ────────────────────────────
function CommunityWorkspace({ communityId, section, groupId, meuId, onAviso }) {
  const navigate = useNavigate();
  const [estado, setEstado] = useState({ loading: true, data: null, erro: null });
  const [versao, setVersao] = useState(0);
  const [modal, setModal] = useState(null); // 'add' | 'group' | 'members' | 'leave' | 'delete'
  const [ocupado, setOcupado] = useState(false);
  const timer = useRef(null);

  // O navigate muda a cada rota (BrowserRouter): guardado num ref para o
  // efeito do socket não sair/entrar da sala a cada grupo aberto.
  const navigateRef = useRef(navigate);
  useEffect(() => { navigateRef.current = navigate; }, [navigate]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  const recarregarEmBreve = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setVersao((v) => v + 1), 400);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    let ativo = true;
    communityService.get(communityId)
      .then((data) => { if (ativo) setEstado({ loading: false, data, erro: null }); })
      .catch((err) => { if (ativo) setEstado({ loading: false, data: null, erro: mensagemDeErro(err, 'Comunidade não encontrada.') }); });
    return () => { ativo = false; };
  }, [communityId, versao]);

  // Abrir um grupo zera as não lidas dele (o servidor marca ao entrar na sala).
  useEffect(() => {
    if (groupId) recarregarEmBreve();
  }, [groupId, recarregarEmBreve]);

  // Tempo real do hub: prévias, membros, eventos e comunidade apagada.
  useEffect(() => {
    const id = Number(communityId);
    const entrar = () => socket.emit('join_community', id);
    const daqui = (p) => String(p?.community_id) === String(communityId);
    const onMudanca = (p) => { if (daqui(p)) recarregarEmBreve(); };
    const onApagada = (p) => {
      if (!daqui(p)) return;
      onAviso('Esta comunidade foi apagada.');
      navigateRef.current(rotaComunidades(), { replace: true });
    };
    if (socket.connected) entrar();
    socket.on('connect', entrar);
    ['community_activity', 'community_updated', 'community_event_updated', 'community_added'].forEach((ev) => socket.on(ev, onMudanca));
    socket.on('community_deleted', onApagada);
    return () => {
      socket.off('connect', entrar);
      ['community_activity', 'community_updated', 'community_event_updated', 'community_added'].forEach((ev) => socket.off(ev, onMudanca));
      socket.off('community_deleted', onApagada);
      socket.emit('leave_community', id);
    };
  }, [communityId, onAviso, recarregarEmBreve]);

  const data = estado.data;
  const ativo = data?.membership?.status === 'active';
  const abrirHub = () => navigate(rotaComunidade(communityId));

  const entrar = async () => {
    try {
      const r = await communityService.join(communityId);
      onAviso(r.status === 'active' ? 'Bem-vindo(a) à comunidade!' : 'Pedido enviado. Um administrador vai analisar.');
      recarregar();
    } catch (err) {
      onAviso(mensagemDeErro(err));
    }
  };

  const entrarNoGrupo = async (g) => {
    try {
      await communityService.joinGroup(communityId, g.id);
      recarregar();
      navigate(rotaGrupo(communityId, g.id));
    } catch (err) {
      onAviso(mensagemDeErro(err));
    }
  };

  const sairOuApagar = async () => {
    const apagar = modal === 'delete';
    setOcupado(true);
    try {
      if (apagar) await communityService.remove(communityId);
      else await communityService.leave(communityId);
      setModal(null);
      onAviso(apagar ? 'Comunidade apagada.' : 'Você saiu da comunidade.');
      navigate(rotaComunidades(), { replace: true });
    } catch (err) {
      onAviso(mensagemDeErro(err));
      setOcupado(false);
    }
  };

  let direita;
  if (section === SECAO_GRUPOS && groupId && ativo) {
    direita = <GroupChat key={groupId} communityId={communityId} groupId={groupId} community={data} onBack={abrirHub} onAviso={onAviso} />;
  } else if (section === SECAO_EVENTOS && ativo) {
    direita = <CommunityEvents community={data} meuId={meuId} onBack={abrirHub} onAviso={onAviso} onChanged={recarregarEmBreve} />;
  } else {
    direita = (
      <div className="communities-placeholder">
        {data ? <CommunityAvatar src={data.avatar_url} name={data.name} size={72} /> : <span className="empty-badge"><UsersRound size={28} aria-hidden="true" /></span>}
        <h2>{data ? data.name : 'Comunidade'}</h2>
        <p>{ativo ? 'Abra o Avisos ou um grupo ao lado para conversar.' : 'Entre na comunidade para ver os avisos, grupos e eventos.'}</p>
      </div>
    );
  }

  return (
    <>
      <div className="communities-left">
        <CommunityHub
          data={data}
          loading={estado.loading}
          erro={estado.erro}
          groupId={groupId}
          section={section}
          onBack={() => navigate(rotaComunidades())}
          onOpenGroup={(id) => navigate(rotaGrupo(communityId, id))}
          onOpenEvents={() => navigate(rotaEventos(communityId))}
          onAddMatches={() => setModal('add')}
          onCreateGroup={() => setModal('group')}
          onJoinGroup={entrarNoGrupo}
          onMembers={() => setModal('members')}
          onJoin={entrar}
          onLeave={() => setModal('leave')}
          onDelete={() => setModal('delete')}
        />
      </div>
      <div className="communities-right">{direita}</div>

      <AddMatchesModal
        open={modal === 'add'}
        community={data}
        onClose={() => setModal(null)}
        onAdded={(r) => {
          setModal(null);
          const n = r.added?.length || 0;
          onAviso(n ? `${n} ${n === 1 ? 'pessoa adicionada' : 'pessoas adicionadas'} à comunidade.` : 'Essas pessoas já estavam na comunidade.');
          recarregar();
        }}
      />
      <CreateGroupModal
        open={modal === 'group'}
        communityId={communityId}
        onClose={() => setModal(null)}
        onCreated={(g) => {
          setModal(null);
          onAviso(`Grupo “${g.name}” criado.`);
          recarregar();
          navigate(rotaGrupo(communityId, g.id));
        }}
      />
      <MembersModal open={modal === 'members'} community={data} onClose={() => setModal(null)} onChanged={recarregar} />
      <ConfirmDialog
        open={modal === 'leave' || modal === 'delete'}
        Icon={modal === 'delete' ? Trash2 : LogOut}
        title={modal === 'delete' ? `Apagar “${data?.name || ''}”?` : `Sair de “${data?.name || ''}”?`}
        message={modal === 'delete'
          ? 'A comunidade, os grupos, as mensagens e os eventos serão apagados para todos. Não dá para voltar atrás.'
          : 'Você sai de todos os grupos desta comunidade e das presenças confirmadas nos eventos dela.'}
        confirmLabel={modal === 'delete' ? 'Apagar comunidade' : 'Sair'}
        busy={ocupado}
        onConfirm={sairOuApagar}
        onCancel={() => { if (!ocupado) setModal(null); }}
      />
    </>
  );
}

export default function Communities() {
  const { communityId, section, groupId } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const [aviso, setAviso] = useState(null);
  const [criando, setCriando] = useState(false);
  const timer = useRef(null);

  const mostrarAviso = useCallback((texto) => {
    setAviso(texto);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAviso(null), 3500);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const detalhe = !!communityId && (section === SECAO_EVENTOS || (section === SECAO_GRUPOS && !!groupId));

  return (
    <div className={`communities-page ${detalhe ? 'has-detail' : ''} ${section === SECAO_GRUPOS && groupId ? 'is-chat' : ''}`}>
      <AppSidebar user={user} />
      <div className="communities-shell">
        {communityId ? (
          <CommunityWorkspace
            key={communityId}
            communityId={communityId}
            section={section}
            groupId={groupId}
            meuId={user?.id}
            onAviso={mostrarAviso}
          />
        ) : (
          <>
            <div className="communities-left">
              <CommunityList onCreate={() => setCriando(true)} onAviso={mostrarAviso} />
            </div>
            <div className="communities-right">
              <div className="communities-placeholder">
                <span className="empty-badge"><UsersRound size={28} aria-hidden="true" /></span>
                <h2>Comunidades do Openest</h2>
                <p>Reúna seus Matches num só lugar: um canal de Avisos, grupos por assunto e eventos para se encontrarem.</p>
                <button type="button" className="community-btn community-btn--primary" onClick={() => setCriando(true)}>
                  <Plus size={16} aria-hidden="true" /> Nova comunidade
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {aviso ? <div className="chat-toast" role="status">{aviso}</div> : null}
      <CreateCommunityModal
        open={criando}
        onClose={() => setCriando(false)}
        onCreated={(c) => {
          setCriando(false);
          mostrarAviso(c.member_count > 1 ? `Comunidade criada com ${c.member_count - 1} Match(es).` : 'Comunidade criada!');
          navigate(rotaComunidade(c.id));
        }}
      />
    </div>
  );
}

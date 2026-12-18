// Modais das Comunidades: criar comunidade (com Matches), adicionar Matches,
// novo grupo, novo evento, participantes (com pedidos de entrada) e membros
// de um subgrupo (clique no nome do grupo, no chat).
// Cada modal só monta o conteúdo quando abre: o formulário sempre começa limpo.
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check, ChevronRight, Globe, ImagePlus, Loader2, Lock, Search, ShieldCheck, UserCheck, UserPlus, UserX, X,
} from 'lucide-react';
import { AuthContext } from '../../contexts/AuthContext';
import MemberProfileModal from '../../components/MemberProfile/MemberProfileModal';
import { Avatar } from '../Chat/components/ChatBits';
import { ProfileBadge } from './communityBits';
import { membros, paraInputDataHora, participantes } from './communityUtils';
import communityService, { CATEGORIES, PRIVACY_OPTIONS, mensagemDeErro } from '../../services/communityService';

const normalizar = (t = '') => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const ICONES_PRIVACIDADE = { open: Globe, approval: ShieldCheck, invite_only: Lock };

function Modal({ title, subtitle, onClose, children, footer, testId, busy = false }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  return createPortal(
    <div className="community-modal-overlay" onClick={busy ? undefined : onClose}>
      <div
        className="community-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid={testId}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="community-modal__header">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar" disabled={busy}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="community-modal__body">{children}</div>
        {footer ? <footer className="community-modal__footer">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}

// Lista de Matches com busca e caixas de seleção (1 clique por pessoa).
function MatchPicker({ matches, loading, selected, onToggle, emptyText }) {
  const [busca, setBusca] = useState('');
  const visiveis = useMemo(() => {
    const termo = normalizar(busca);
    return termo ? matches.filter((m) => normalizar(m.name).includes(termo)) : matches;
  }, [matches, busca]);

  return (
    <div className="match-picker">
      <label className="match-picker__search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          placeholder="Buscar nos seus Matches"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          aria-label="Buscar nos seus Matches"
        />
      </label>
      {loading ? (
        <p className="match-picker__empty"><Loader2 size={18} className="spin" aria-hidden="true" /> Carregando seus Matches…</p>
      ) : visiveis.length ? (
        <ul className="match-picker__list" data-testid="match-picker-list">
          {visiveis.map((m) => {
            const marcado = selected.has(m.id);
            return (
              <li key={m.id}>
                <label className={`match-row ${marcado ? 'is-selected' : ''}`} data-testid={`match-option-${m.id}`}>
                  <input type="checkbox" checked={marcado} onChange={() => onToggle(m.id)} />
                  <Avatar src={m.avatar} name={m.name} size={40} />
                  <span className="match-row__texts">
                    <strong>{m.name}</strong>
                    <span className="match-row__meta">
                      <ProfileBadge label={m.relationship_label} />
                      {m.gender ? <span>{m.gender}</span> : null}
                    </span>
                  </span>
                  <span className="match-row__check" aria-hidden="true">{marcado ? <Check size={14} /> : null}</span>
                </label>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="match-picker__empty">{busca ? `Ninguém com “${busca}” nos seus Matches.` : emptyText}</p>
      )}
    </div>
  );
}

const useSelecao = () => {
  const [selected, setSelected] = useState(() => new Set());
  const toggle = (id) => setSelected((prev) => {
    const novo = new Set(prev);
    if (novo.has(id)) novo.delete(id);
    else novo.add(id);
    return novo;
  });
  return [selected, toggle];
};

// ── Criar comunidade ───────────────────────────────────────────────────────
function CreateCommunityContent({ onClose, onCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Geral');
  const [privacy, setPrivacy] = useState('open');
  const [foto, setFoto] = useState(null);
  const [matches, setMatches] = useState({ loading: true, list: [] });
  const [selected, toggle] = useSelecao();
  const [saving, setSaving] = useState(false);
  const [erro, setErro] = useState('');
  const fotoInput = useRef(null);
  const previa = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);

  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa); }, [previa]);
  useEffect(() => {
    let ativo = true;
    communityService.myMatches()
      .then((list) => { if (ativo) setMatches({ loading: false, list }); })
      .catch(() => { if (ativo) setMatches({ loading: false, list: [] }); });
    return () => { ativo = false; };
  }, []);

  const escolherFoto = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setErro('Escolha um arquivo de imagem.');
    if (file.size > 5 * 1024 * 1024) return setErro('A foto pode ter até 5MB.');
    setErro('');
    setFoto(file);
  };

  const criar = async (e) => {
    e.preventDefault();
    if (name.trim().length < 3) return setErro('Dê um nome com pelo menos 3 letras.');
    setSaving(true);
    setErro('');
    try {
      const avatar_url = foto ? await communityService.uploadAvatar(foto) : null;
      const comunidade = await communityService.create({
        name: name.trim(), description: description.trim(), category, privacy, avatar_url,
        initialMemberIds: [...selected],
      });
      onCreated?.(comunidade);
    } catch (err) {
      setErro(mensagemDeErro(err, 'Não foi possível criar a comunidade.'));
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Nova comunidade"
      subtitle="Reúna seus Matches com um canal de Avisos, grupos temáticos e eventos."
      onClose={onClose}
      busy={saving}
      testId="create-community-modal"
      footer={(
        <>
          <button type="button" className="community-btn" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="submit" form="form-nova-comunidade" className="community-btn community-btn--primary" disabled={saving} data-testid="create-community-submit">
            {saving ? 'Criando…' : selected.size ? `Criar e adicionar ${selected.size}` : 'Criar comunidade'}
          </button>
        </>
      )}
    >
      <form id="form-nova-comunidade" className="community-form" onSubmit={criar}>
        <div className="community-form__photo-row">
          <button type="button" className="community-form__photo" onClick={() => fotoInput.current?.click()} aria-label="Escolher foto da comunidade">
            {previa ? <img src={previa} alt="" /> : <ImagePlus size={26} aria-hidden="true" />}
          </button>
          <div className="community-form__field community-form__grow">
            <label htmlFor="community-name">Nome</label>
            <input id="community-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Casais Liberais do Recife" autoFocus />
          </div>
          <input ref={fotoInput} type="file" accept="image/*" hidden onChange={escolherFoto} />
        </div>

        <div className="community-form__field">
          <label htmlFor="community-description">Descrição</label>
          <textarea id="community-description" rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Do que se trata, regras de convivência…" />
        </div>

        <fieldset className="community-form__field">
          <legend>Categoria</legend>
          <div className="community-chips" role="radiogroup" aria-label="Categoria">
            {CATEGORIES.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={category === c} className={`community-filter ${category === c ? 'is-active' : ''}`} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="community-form__field">
          <legend>Privacidade</legend>
          <div className="privacy-options" role="radiogroup" aria-label="Privacidade">
            {PRIVACY_OPTIONS.map((p) => {
              const Icon = ICONES_PRIVACIDADE[p.value];
              return (
                <button key={p.value} type="button" role="radio" aria-checked={privacy === p.value} className={`privacy-option ${privacy === p.value ? 'is-active' : ''}`} onClick={() => setPrivacy(p.value)}>
                  <Icon size={18} aria-hidden="true" />
                  <span><strong>{p.label}</strong><small>{p.description}</small></span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="community-form__field">
          <legend>Adicionar Matches agora <small>({selected.size} selecionado{selected.size === 1 ? '' : 's'})</small></legend>
          <MatchPicker
            matches={matches.list}
            loading={matches.loading}
            selected={selected}
            onToggle={toggle}
            emptyText="Você ainda não tem Matches. Dá para adicionar depois."
          />
        </fieldset>
        {erro ? <p className="community-form__error" role="alert">{erro}</p> : null}
      </form>
    </Modal>
  );
}
export function CreateCommunityModal({ open, ...props }) {
  return open ? <CreateCommunityContent {...props} /> : null;
}

// ── Adicionar Matches ──────────────────────────────────────────────────────
function AddMatchesContent({ community, onClose, onAdded }) {
  const [estado, setEstado] = useState({ loading: true, list: [], canAdd: true });
  const [selected, toggle] = useSelecao();
  const [saving, setSaving] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    let ativo = true;
    communityService.eligibleMatches(community.id)
      .then((r) => { if (ativo) setEstado({ loading: false, list: r.matches || [], canAdd: r.can_add !== false }); })
      .catch((err) => { if (ativo) { setEstado({ loading: false, list: [], canAdd: false }); setErro(mensagemDeErro(err)); } });
    return () => { ativo = false; };
  }, [community.id]);

  const adicionar = async () => {
    setSaving(true);
    setErro('');
    try {
      const resultado = await communityService.addMatches(community.id, [...selected]);
      onAdded?.(resultado);
    } catch (err) {
      setErro(mensagemDeErro(err, 'Não foi possível adicionar agora.'));
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Adicionar Matches"
      subtitle={`Quem você escolher entra em “${community.name}”, no Avisos e no Geral.`}
      onClose={onClose}
      busy={saving}
      testId="add-matches-modal"
      footer={(
        <>
          <button type="button" className="community-btn" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="button" className="community-btn community-btn--primary" onClick={adicionar} disabled={saving || !selected.size || !estado.canAdd} data-testid="add-matches-submit">
            <UserPlus size={16} aria-hidden="true" /> {saving ? 'Adicionando…' : `Adicionar${selected.size ? ` (${selected.size})` : ''}`}
          </button>
        </>
      )}
    >
      {estado.canAdd ? (
        <MatchPicker
          matches={estado.list}
          loading={estado.loading}
          selected={selected}
          onToggle={toggle}
          emptyText="Todos os seus Matches já estão aqui (ou você ainda não tem Matches)."
        />
      ) : (
        <p className="match-picker__empty">Só administradores podem adicionar pessoas nesta comunidade.</p>
      )}
      {erro ? <p className="community-form__error" role="alert">{erro}</p> : null}
    </Modal>
  );
}
export function AddMatchesModal({ open, ...props }) {
  return open && props.community ? <AddMatchesContent {...props} /> : null;
}

// ── Novo grupo ─────────────────────────────────────────────────────────────
function CreateGroupContent({ communityId, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [erro, setErro] = useState('');

  const criar = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return setErro('Dê um nome ao grupo.');
    setSaving(true);
    setErro('');
    try {
      onCreated?.(await communityService.createGroup(communityId, { name: name.trim(), description: description.trim() }));
    } catch (err) {
      setErro(mensagemDeErro(err, 'Não foi possível criar o grupo.'));
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Novo grupo"
      subtitle="Um assunto ou público da comunidade (ex.: Casais, Solteiros, Rolês)."
      onClose={onClose}
      busy={saving}
      testId="create-group-modal"
      footer={(
        <>
          <button type="button" className="community-btn" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="submit" form="form-novo-grupo" className="community-btn community-btn--primary" disabled={saving}>{saving ? 'Criando…' : 'Criar grupo'}</button>
        </>
      )}
    >
      <form id="form-novo-grupo" className="community-form" onSubmit={criar}>
        <div className="community-form__field">
          <label htmlFor="group-name">Nome do grupo</label>
          <input id="group-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Casais" autoFocus />
        </div>
        <div className="community-form__field">
          <label htmlFor="group-description">Descrição (opcional)</label>
          <textarea id="group-description" rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        {erro ? <p className="community-form__error" role="alert">{erro}</p> : null}
      </form>
    </Modal>
  );
}
export function CreateGroupModal({ open, ...props }) {
  return open ? <CreateGroupContent {...props} /> : null;
}

// ── Novo evento ────────────────────────────────────────────────────────────
function CreateEventContent({ communityId, onClose, onCreated }) {
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState(() => {
    const amanha = new Date();
    amanha.setDate(amanha.getDate() + 1);
    amanha.setHours(20, 0, 0, 0);
    return paraInputDataHora(amanha);
  });
  const [minimo] = useState(() => paraInputDataHora(new Date()));
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [erro, setErro] = useState('');

  const criar = async (e) => {
    e.preventDefault();
    if (title.trim().length < 3) return setErro('Dê um título com pelo menos 3 letras.');
    const data = new Date(when);
    if (Number.isNaN(data.getTime())) return setErro('Escolha a data e a hora.');
    setSaving(true);
    setErro('');
    try {
      onCreated?.(await communityService.createEvent(communityId, {
        title: title.trim(), event_date: data.toISOString(), location: location.trim(), description: description.trim(),
      }));
    } catch (err) {
      setErro(mensagemDeErro(err, 'Não foi possível criar o evento.'));
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Novo evento"
      subtitle="Quem confirmar presença vê o evento também em Encontros."
      onClose={onClose}
      busy={saving}
      testId="create-event-modal"
      footer={(
        <>
          <button type="button" className="community-btn" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="submit" form="form-novo-evento" className="community-btn community-btn--primary" disabled={saving}>{saving ? 'Criando…' : 'Criar evento'}</button>
        </>
      )}
    >
      <form id="form-novo-evento" className="community-form" onSubmit={criar}>
        <div className="community-form__field">
          <label htmlFor="event-title">Título</label>
          <input id="event-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Happy hour dos casais" autoFocus />
        </div>
        <div className="community-form__row">
          <div className="community-form__field">
            <label htmlFor="event-when">Data e hora</label>
            <input id="event-when" type="datetime-local" value={when} min={minimo} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <div className="community-form__field">
            <label htmlFor="event-location">Local</label>
            <input id="event-location" value={location} maxLength={200} onChange={(e) => setLocation(e.target.value)} placeholder="Ex.: Bar do Centro" />
          </div>
        </div>
        <div className="community-form__field">
          <label htmlFor="event-description">Detalhes (opcional)</label>
          <textarea id="event-description" rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        {erro ? <p className="community-form__error" role="alert">{erro}</p> : null}
      </form>
    </Modal>
  );
}
export function CreateEventModal({ open, ...props }) {
  return open ? <CreateEventContent {...props} /> : null;
}

// ── Participantes da comunidade (+ pedidos de entrada para admins) ou, com
// `group`, os membros de um subgrupo (clique no nome do grupo, no chat) ────
function MembersContent({ community, group, onClose, onChanged }) {
  const { user } = useContext(AuthContext);
  const meuId = user?.id ? String(user.id) : '';
  // Clicar num participante abre o perfil dele (Stories + Curtir / Dar Match).
  const [perfil, setPerfil] = useState(null);
  const [estado, setEstado] = useState({ loading: true, members: [], requests: [] });
  const [versao, setVersao] = useState(0);
  const [ocupado, setOcupado] = useState(null);
  const [erro, setErro] = useState('');
  const groupId = group?.id ?? null;
  const doGrupo = groupId != null;

  useEffect(() => {
    let ativo = true;
    const carregar = groupId != null
      ? communityService.groupMembers(community.id, groupId).then((r) => [r?.members || [], []])
      : Promise.all([
        communityService.members(community.id),
        community.is_admin ? communityService.requests(community.id) : Promise.resolve([]),
      ]);
    carregar
      .then(([members, requests]) => { if (ativo) setEstado({ loading: false, members, requests }); })
      .catch((err) => { if (ativo) { setEstado((e) => ({ ...e, loading: false })); setErro(mensagemDeErro(err)); } });
    return () => { ativo = false; };
  }, [community.id, community.is_admin, groupId, versao]);

  const responder = async (userId, aprovar) => {
    setOcupado(userId);
    try {
      if (aprovar) await communityService.approve(community.id, userId);
      else await communityService.reject(community.id, userId);
      setVersao((v) => v + 1);
      onChanged?.();
    } catch (err) {
      setErro(mensagemDeErro(err));
    } finally {
      setOcupado(null);
    }
  };

  return (
    <Modal
      title={doGrupo ? 'Membros do grupo' : 'Participantes'}
      subtitle={doGrupo ? [group.name, community.name].filter(Boolean).join(' · ') : community.name}
      onClose={onClose}
      testId={doGrupo ? 'group-members-modal' : 'members-modal'}
    >
      {estado.requests.length ? (
        <section className="members-section" aria-label="Pedidos de entrada">
          <h3>Pedidos de entrada</h3>
          <ul className="members-list">
            {estado.requests.map((r) => (
              <li key={r.id} className="member-row">
                <Avatar src={r.avatar} name={r.name} size={40} />
                <span className="member-row__texts"><strong>{r.name}</strong><ProfileBadge label={r.relationship_label} /></span>
                <span className="member-row__actions">
                  <button type="button" className="community-btn community-btn--sm" onClick={() => responder(r.id, false)} disabled={ocupado === r.id} aria-label={`Recusar ${r.name}`}>
                    <UserX size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="community-btn community-btn--sm community-btn--primary" onClick={() => responder(r.id, true)} disabled={ocupado === r.id} data-testid={`approve-${r.id}`}>
                    <UserCheck size={15} aria-hidden="true" /> Aprovar
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="members-section" aria-label="Participantes">
        <h3>{estado.loading ? 'Carregando…' : doGrupo ? membros(estado.members.length) : participantes(estado.members.length)}</h3>
        <ul className="members-list">
          {estado.members.map((m) => {
            const souEu = String(m.id) === meuId;
            const conteudo = (
              <>
                <Avatar src={m.avatar} name={m.name} size={40} />
                <span className="member-row__texts"><strong>{souEu ? `${m.name} (você)` : m.name}</strong><ProfileBadge label={m.relationship_label} /></span>
                {m.role === 'admin' ? <span className="community-chip community-chip--accent">Admin</span> : null}
              </>
            );
            return (
              <li key={m.id} className="member-row">
                {souEu ? conteudo : (
                  <button type="button" className="member-row__open" onClick={() => setPerfil(m)} data-testid={`member-${m.id}`} aria-label={`Ver perfil de ${m.name}`}>
                    {conteudo}
                    <ChevronRight size={16} aria-hidden="true" className="member-row__chevron" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {erro ? <p className="community-form__error" role="alert">{erro}</p> : null}
      <MemberProfileModal
        open={!!perfil}
        userId={perfil?.id}
        name={perfil?.name}
        communityId={community.id}
        communityName={community.name}
        onClose={() => setPerfil(null)}
      />
    </Modal>
  );
}
export function MembersModal({ open, ...props }) {
  return open && props.community ? <MembersContent {...props} /> : null;
}
// Membros de um subgrupo: a mesma lista (Admin, Individual/Casal) e o mesmo
// clique → perfil com Stories e Curtir / Dar Match.
export function GroupMembersModal({ open, ...props }) {
  return open && props.community && props.group ? <MembersContent {...props} /> : null;
}

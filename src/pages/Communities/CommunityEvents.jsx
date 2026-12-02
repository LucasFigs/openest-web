// Eventos da comunidade: próximos e anteriores, confirmar presença (vai para
// Encontros) e criar evento.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, CalendarPlus, CircleCheck, Clock, Loader2, MapPin, Trash2, Users } from 'lucide-react';
import communityService, { mensagemDeErro } from '../../services/communityService';
import { diaEMes, formatarDataEvento } from './communityUtils';
import { CreateEventModal } from './CommunityModals';
import ConfirmDialog from '../Chat/components/ConfirmDialog';
import { ConfirmedPreview, WhoIsGoingModal } from '../../components/ConfirmedUsers/ConfirmedUsers';

function EventCard({ evento, passado, podeApagar, ocupado, onRsvp, onApagar, onVerConfirmados }) {
  const confirmados = Array.isArray(evento.confirmedUsers) ? evento.confirmedUsers : [];
  const total = evento.confirmedCount ?? evento.going_count ?? confirmados.length;
  const { dia, mes } = diaEMes(evento.event_date);
  return (
    <li className={`community-event ${passado ? 'is-past' : ''}`} data-testid={`community-event-${evento.id}`}>
      <span className="community-event__date" aria-hidden="true">
        <strong>{dia}</strong>
        <small>{mes}</small>
      </span>
      <div className="community-event__body">
        <h3>{evento.title}</h3>
        <p><Clock size={14} aria-hidden="true" /> {formatarDataEvento(evento.event_date)}</p>
        {evento.location ? <p><MapPin size={14} aria-hidden="true" /> {evento.location}</p> : null}
        {evento.description ? <p className="community-event__description">{evento.description}</p> : null}
        <button
          type="button"
          className="community-event__count"
          onClick={() => onVerConfirmados(evento)}
          disabled={!confirmados.length}
          data-testid={`event-count-${evento.id}`}
        >
          <Users size={14} aria-hidden="true" /> {total} confirmado{total === 1 ? '' : 's'}
        </button>
        {/* Quem vai: avatares + nomes; clique abre a lista completa. */}
        <ConfirmedPreview users={confirmados} prefix={passado ? 'Foram' : 'Vão'} onOpen={() => onVerConfirmados(evento)} testId={`event-going-${evento.id}`} />
      </div>
      <div className="community-event__actions">
        {!passado ? (
          <button
            type="button"
            className={`community-btn community-btn--sm ${evento.going ? 'is-going' : 'community-btn--primary'}`}
            onClick={() => onRsvp(evento)}
            disabled={ocupado}
            aria-pressed={evento.going}
            data-testid={`rsvp-${evento.id}`}
          >
            {evento.going ? <><CircleCheck size={15} aria-hidden="true" /> Vou</> : 'Confirmar presença'}
          </button>
        ) : null}
        {podeApagar ? (
          <button type="button" className="icon-btn icon-btn--sm" onClick={() => onApagar(evento)} aria-label={`Apagar ${evento.title}`}>
            <Trash2 size={15} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </li>
  );
}

export default function CommunityEvents({ community, meuId, onBack, onAviso, onChanged }) {
  const [estado, setEstado] = useState({ loading: true, upcoming: [], past: [] });
  const [versao, setVersao] = useState(0);
  const [criando, setCriando] = useState(false);
  const [ocupado, setOcupado] = useState(null);
  const [apagando, setApagando] = useState(null);
  const [quemVai, setQuemVai] = useState(null);

  useEffect(() => {
    let ativo = true;
    communityService.events(community.id)
      .then((r) => { if (ativo) setEstado({ loading: false, upcoming: r.upcoming || [], past: r.past || [] }); })
      .catch((err) => { if (ativo) { setEstado((e) => ({ ...e, loading: false })); onAviso?.(mensagemDeErro(err)); } });
    return () => { ativo = false; };
  }, [community.id, versao, onAviso]);

  const recarregar = () => { setVersao((v) => v + 1); onChanged?.(); };

  const rsvp = async (evento) => {
    setOcupado(evento.id);
    try {
      const atualizado = await communityService.rsvp(community.id, evento.id, !evento.going);
      setEstado((e) => ({ ...e, upcoming: e.upcoming.map((x) => (x.id === evento.id ? atualizado : x)) }));
      onAviso?.(atualizado.going ? 'Presença confirmada. O evento também aparece em Encontros.' : 'Presença cancelada.');
      onChanged?.();
    } catch (err) {
      onAviso?.(mensagemDeErro(err));
    } finally {
      setOcupado(null);
    }
  };

  const apagar = async () => {
    const evento = apagando;
    try {
      await communityService.removeEvent(community.id, evento.id);
      setApagando(null);
      recarregar();
      onAviso?.('Evento apagado.');
    } catch (err) {
      setApagando(null);
      onAviso?.(mensagemDeErro(err));
    }
  };

  const podeApagar = (e) => community.is_admin || String(e.created_by) === String(meuId);

  return (
    <section className="community-events" aria-label="Eventos da comunidade" data-testid="community-events">
      <header className="community-pane-header">
        <button type="button" className="icon-btn community-back" onClick={onBack} aria-label="Voltar para a comunidade">
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="community-pane-header__titles">
          <h2>Eventos</h2>
          <span>{community.name}</span>
        </div>
        <button type="button" className="community-btn community-btn--primary community-btn--sm" onClick={() => setCriando(true)} data-testid="new-event">
          <CalendarPlus size={16} aria-hidden="true" /> Criar evento
        </button>
      </header>

      <div className="community-events__scroll">
        {estado.loading ? <p className="community-chat__state"><Loader2 size={18} className="spin" aria-hidden="true" /> Carregando…</p> : (
          <>
            <h3 className="community-section-title">Eventos próximos</h3>
            {estado.upcoming.length ? (
              <ul className="community-event-list">
                {estado.upcoming.map((e) => (
                  <EventCard key={e.id} evento={e} podeApagar={podeApagar(e)} ocupado={ocupado === e.id} onRsvp={rsvp} onApagar={setApagando} onVerConfirmados={setQuemVai} />
                ))}
              </ul>
            ) : <p className="community-empty">Nenhum evento marcado. Que tal criar o primeiro?</p>}

            <h3 className="community-section-title">Eventos anteriores</h3>
            {estado.past.length ? (
              <ul className="community-event-list">
                {estado.past.map((e) => (
                  <EventCard key={e.id} evento={e} passado podeApagar={podeApagar(e)} onRsvp={rsvp} onApagar={setApagando} onVerConfirmados={setQuemVai} />
                ))}
              </ul>
            ) : <p className="community-empty">Nada por aqui ainda.</p>}
          </>
        )}
      </div>

      <CreateEventModal
        open={criando}
        communityId={community.id}
        onClose={() => setCriando(false)}
        onCreated={() => { setCriando(false); recarregar(); onAviso?.('Evento criado. Você já está confirmado.'); }}
      />
      <ConfirmDialog
        open={!!apagando}
        Icon={Trash2}
        title={`Apagar “${apagando?.title || ''}”?`}
        message="O evento some para todos da comunidade e sai dos Encontros de quem confirmou."
        confirmLabel="Apagar evento"
        onConfirm={apagar}
        onCancel={() => setApagando(null)}
      />
      <WhoIsGoingModal
        open={!!quemVai}
        users={quemVai?.confirmedUsers || []}
        subtitle={quemVai ? `${quemVai.title} · ${(quemVai.confirmedUsers || []).length} confirmado${(quemVai.confirmedUsers || []).length === 1 ? '' : 's'}` : ''}
        communityId={community.id}
        communityName={community.name}
        onClose={() => setQuemVai(null)}
      />
    </section>
  );
}

// Fotos do perfil no padrão Stories: barrinhas segmentadas no topo (uma por
// foto), a ativa enche em 4,5 s e avança sozinha em loop.
//   • clique/toque na metade esquerda → foto anterior; na direita → próxima;
//   • segurar (pointerdown) pausa; soltar (pointerup) retoma — sem trocar;
//   • setas discretas no hover (mouse) e ← → no teclado.
// A barra é uma animação CSS: o avanço vem do `animationend` e a pausa do
// `animation-play-state` (sem timers). A barra só anda depois que a foto
// carregou. Sem fotos: cartão com as iniciais, sem barrinhas vazias.
import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const DURACAO_MS = 4500;
// Até isso é um toque (troca de foto); mais que isso é "segurar para ver".
const TOQUE_MAX_MS = 250;

const iniciaisDe = (nome = '') => String(nome)
  .trim()
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((p) => p[0]?.toUpperCase())
  .join('') || '?';

export default function ProfileStories({ photos = [], name = '', paused = false, durationMs = DURACAO_MS }) {
  const total = photos.length;
  const [indice, setIndice] = useState(0);
  // Muda a cada navegação: remonta a barra ativa e a animação recomeça.
  const [rodada, setRodada] = useState(0);
  const [toque, setToque] = useState(null); // { inicio } enquanto o dedo/clique está pressionado
  const [prontas, setProntas] = useState(() => new Set()); // fotos já carregadas (ou que falharam)
  const [falhas, setFalhas] = useState(() => new Set());

  if (total === 0) {
    return (
      <div className="stories stories--empty" data-testid="profile-stories-empty">
        <span className="stories__initials" aria-hidden="true">{iniciaisDe(name)}</span>
        <span className="stories__empty-text">{name ? `${name} ainda não tem fotos` : 'Sem fotos no perfil'}</span>
      </div>
    );
  }

  const atual = Math.min(indice, total - 1);
  const varias = total > 1;
  const segurando = toque !== null;
  const rodando = varias && !paused && !segurando && prontas.has(photos[atual]);

  const irPara = (novo) => {
    setIndice(((novo % total) + total) % total);
    setRodada((r) => r + 1);
  };
  const proxima = () => irPara(atual + 1);
  const anterior = () => irPara(atual - 1);

  const marcar = (setter, url) => setter((prev) => (prev.has(url) ? prev : new Set(prev).add(url)));

  const aoPressionar = (e) => {
    if (e.button !== undefined && e.button !== 0) return; // só o botão principal
    setToque({ inicio: e.timeStamp });
  };
  const aoSoltar = (e) => {
    if (!toque) return;
    const foiToque = e.timeStamp - toque.inicio <= TOQUE_MAX_MS;
    setToque(null);
    if (!foiToque || !varias) return; // segurou para ver: só retoma
    const caixa = e.currentTarget.getBoundingClientRect();
    if (e.clientX - caixa.left < caixa.width / 2) anterior();
    else proxima();
  };
  const aoCancelar = () => setToque(null); // saiu da foto / rolou a tela: só retoma

  const aoTeclar = (e) => {
    if (!varias) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); anterior(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); proxima(); }
  };

  // As setas não disparam a lógica de "metades" da foto.
  const pararPropagacao = (e) => e.stopPropagation();

  return (
    <div
      className={`stories ${segurando ? 'is-holding' : ''}`}
      role="group"
      aria-roledescription="carrossel"
      aria-label={`Fotos de ${name || 'perfil'}`}
      tabIndex={0}
      data-testid="profile-stories"
      data-index={atual}
      data-total={total}
      data-state={rodando ? 'playing' : 'paused'}
      onPointerDown={aoPressionar}
      onPointerUp={aoSoltar}
      onPointerLeave={aoCancelar}
      onPointerCancel={aoCancelar}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={aoTeclar}
    >
      {photos.map((url, i) => (
        falhas.has(url) ? (
          <span
            key={url}
            className={`stories__img stories__img--failed ${i === atual ? 'is-active' : ''}`}
            aria-hidden={i !== atual}
          >
            <span className="stories__initials">{iniciaisDe(name)}</span>
          </span>
        ) : (
          <img
            key={url}
            src={url}
            alt={i === atual ? `Foto ${i + 1} de ${total} de ${name}` : ''}
            className={`stories__img ${i === atual ? 'is-active' : ''}`}
            aria-hidden={i !== atual}
            draggable={false}
            decoding="async"
            onLoad={() => marcar(setProntas, url)}
            onError={() => { marcar(setFalhas, url); marcar(setProntas, url); }}
          />
        )
      ))}

      <span className="stories__shade" aria-hidden="true" />

      <div className="stories__bars" aria-hidden="true">
        {photos.map((url, i) => {
          const ativa = i === atual;
          const animada = ativa && varias;
          let estado = '';
          if (i < atual || (ativa && !varias)) estado = 'is-done';
          else if (animada) estado = 'is-active';
          return (
            <span key={url} className="stories__bar" data-testid="profile-stories-bar">
              <span
                key={animada ? `ativa-${rodada}` : 'fixa'}
                className={`stories__fill ${estado}`}
                style={animada ? { animationDuration: `${durationMs}ms`, animationPlayState: rodando ? 'running' : 'paused' } : undefined}
                onAnimationEnd={animada ? proxima : undefined}
              />
            </span>
          );
        })}
      </div>

      {varias ? (
        <>
          <button
            type="button"
            className="stories__arrow stories__arrow--prev"
            onPointerDown={pararPropagacao}
            onPointerUp={pararPropagacao}
            onClick={anterior}
            aria-label="Foto anterior"
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="stories__arrow stories__arrow--next"
            onPointerDown={pararPropagacao}
            onPointerUp={pararPropagacao}
            onClick={proxima}
            aria-label="Próxima foto"
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </>
      ) : null}
    </div>
  );
}

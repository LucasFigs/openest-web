import { useEffect, useState } from 'react';
import { checkServerNow, isServerOnline, subscribeServerStatus } from '../../services/serverStatus';
import './ServerStatusBanner.css';

// Só aparece se o backend continuar fora por um instante: oscilações curtas
// do túnel não piscam o aviso na apresentação.
const SHOW_DELAY_MS = 1200;

export default function ServerStatusBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer = null;
    const update = (online) => {
      clearTimeout(timer);
      if (online) setVisible(false);
      else timer = setTimeout(() => setVisible(true), SHOW_DELAY_MS);
    };
    update(isServerOnline());
    const unsubscribe = subscribeServerStatus(update);
    // Ao abrir: se a URL principal não responde, já passa para a reserva.
    checkServerNow();
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  if (!visible) return null;

  return (
    <div className="server-status-banner" role="status" aria-live="polite" data-testid="server-status-banner">
      <span className="server-status-banner__dot" aria-hidden="true" />
      Conectando ao servidor Openest...
    </div>
  );
}

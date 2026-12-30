import { useRef, useState, type TouchEvent } from 'react';
import { readNfcCode } from '../services/nfc';
import '../styles/game.css';

// Franja invisible en el borde izquierdo desde la que se puede arrastrar el panel.
const EDGE_WIDTH = 24;
const MAX_PANEL_WIDTH = 300;

// Ancho del panel: hasta 300 px, pero nunca más del 82% de la pantalla.
function getPanelWidth(): number {
  return Math.min(MAX_PANEL_WIDTH, window.innerWidth * 0.82);
}

type ImpostorDrawerProps = {
  disabled: boolean;
  // Recibe el código de la pulsera de la víctima (PULSERA:NN).
  onKill: (braceletCode: string) => void;
};

/**
 * Panel que sale desde el borde izquierdo al arrastrar hacia la derecha
 * y se esconde al arrastrar hacia la izquierda. No muestra ningún indicador en reposo.
 */
export default function ImpostorDrawer({ disabled, onKill }: ImpostorDrawerProps) {
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState('');

  const startX = useRef<number | null>(null);
  const startOffset = useRef(0);

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    const width = getPanelWidth();
    startX.current = event.touches[0].clientX;
    startOffset.current = open ? width : 0;
    setDragging(true);
  }

  function handleTouchMove(event: TouchEvent<HTMLDivElement>) {
    if (startX.current === null) return;
    const width = getPanelWidth();
    const delta = event.touches[0].clientX - startX.current;
    setOffset(Math.min(width, Math.max(0, startOffset.current + delta)));
  }

  function handleTouchEnd() {
    if (startX.current === null) return;
    startX.current = null;
    setDragging(false);

    const width = getPanelWidth();
    const shouldOpen = offset > width / 2;
    setOpen(shouldOpen);
    setOffset(shouldOpen ? width : 0);
  }

  async function handleKill() {
    setMessage('');
    setReading(true);
    const result = await readNfcCode();
    setReading(false);

    if (!result.ok) {
      setMessage(result.message);
      return;
    }

    onKill(result.id);
    setOpen(false);
    setOffset(0);
  }

  const width = getPanelWidth();
  const visible = open || offset > 0;

  const touchHandlers = {
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleTouchEnd,
    onTouchCancel: handleTouchEnd,
  };

  return (
    <div className="impostor-drawer">
      {/* Zona invisible: sin ella no habría dónde empezar a arrastrar con el panel cerrado. */}
      <div
        className="impostor-drawer__edge"
        style={{ width: EDGE_WIDTH }}
        aria-hidden="true"
        {...touchHandlers}
      />

      <div
        className={[
          'impostor-drawer__panel',
          dragging ? 'impostor-drawer__panel--dragging' : '',
          visible ? 'impostor-drawer__panel--visible' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={{
          width,
          transform: `translateX(${-width + offset}px)`,
        }}
        {...touchHandlers}
      >
        <div className="impostor-drawer__body">
          <p>Acerca la pulsera de otro jugador al lector NFC para eliminarlo.</p>

          <button
            type="button"
            className="impostor-drawer__kill"
            disabled={disabled || reading}
            onClick={handleKill}
          >
            {reading ? 'Leyendo pulsera…' : 'Asesinar'}
          </button>

          {message && <p className="impostor-drawer__message">{message}</p>}
        </div>
      </div>
    </div>
  );
}

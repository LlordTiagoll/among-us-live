import { useRef, useState, type TouchEvent } from 'react';
import { readWristbandId } from '../services/nfc';
import '../styles/game.css';

const HANDLE_HEIGHT = 36;
const PANEL_HEIGHT = 170;
// Desplazamiento máximo para mostrar el panel completo.
const OPEN_OFFSET = PANEL_HEIGHT - HANDLE_HEIGHT;

type ImpostorDrawerProps = {
  disabled: boolean;
  onKill: (wristbandId: string) => void;
};

/**
 * Panel que baja desde arriba al arrastrar hacia abajo y se oculta al arrastrar hacia arriba.
 * Solo deja la pestaña visible cuando está cerrado.
 */
export default function ImpostorDrawer({ disabled, onKill }: ImpostorDrawerProps) {
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState('');

  const startY = useRef<number | null>(null);
  const startOffset = useRef(0);
  const moved = useRef(false);

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    startY.current = event.touches[0].clientY;
    startOffset.current = open ? OPEN_OFFSET : 0;
    moved.current = false;
    setDragging(true);
  }

  function handleTouchMove(event: TouchEvent<HTMLDivElement>) {
    if (startY.current === null) return;
    const delta = event.touches[0].clientY - startY.current;
    if (Math.abs(delta) > 6) moved.current = true;
    setOffset(Math.min(OPEN_OFFSET, Math.max(0, startOffset.current + delta)));
  }

  function handleTouchEnd() {
    if (startY.current === null) return;
    startY.current = null;
    setDragging(false);
    const shouldOpen = offset > OPEN_OFFSET / 2;
    setOpen(shouldOpen);
    setOffset(shouldOpen ? OPEN_OFFSET : 0);
  }

  // Un toque sin arrastre alterna el panel, para quien no use gestos.
  function handleHandleClick() {
    if (moved.current) return;
    const next = !open;
    setOpen(next);
    setOffset(next ? OPEN_OFFSET : 0);
  }

  async function handleKill() {
    setMessage('');
    setReading(true);
    const result = await readWristbandId();
    setReading(false);

    if (!result.ok) {
      setMessage(result.message);
      return;
    }

    onKill(result.id);
    setOpen(false);
    setOffset(0);
  }

  const translateY = -PANEL_HEIGHT + HANDLE_HEIGHT + offset;

  return (
    <div className="impostor-drawer">
      <div
        className={`impostor-drawer__panel${dragging ? ' impostor-drawer__panel--dragging' : ''}`}
        style={{ transform: `translateY(${translateY}px)` }}
      >
        <div
          className="impostor-drawer__handle"
          role="button"
          tabIndex={0}
          aria-expanded={open}
          aria-label={open ? 'Ocultar panel del impostor' : 'Mostrar panel del impostor'}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onClick={handleHandleClick}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') handleHandleClick();
          }}
        >
          <span className="impostor-drawer__grip" />
        </div>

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

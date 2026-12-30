import { useEffect, useRef, useState } from 'react';
import { TASK_DURATION_FACTOR } from '../../config/game';

type UploadDataGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const TICK_MS = 50;
// Tiempo que hay que mantener pulsado: 3 segundos por defecto, escala con el factor.
const HOLD_MS = 3000 * TASK_DURATION_FACTOR;
const FILL_PER_TICK = 100 / (HOLD_MS / TICK_MS);
const DRAIN_PER_TICK = 1;

export default function UploadDataGame({ onComplete, onClose }: UploadDataGameProps) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const notified = useRef(false);

  useEffect(() => {
    if (done && !notified.current) {
      notified.current = true;
      onComplete();
    }
  }, [done, onComplete]);

  useEffect(() => {
    if (done) return;

    const interval = window.setInterval(() => {
      setProgress((previous) => {
        const next = holding
          ? previous + FILL_PER_TICK
          : Math.max(0, previous - DRAIN_PER_TICK);
        return Math.min(100, next);
      });
    }, TICK_MS);

    return () => window.clearInterval(interval);
  }, [holding, done]);

  useEffect(() => {
    if (progress >= 100) setDone(true);
  }, [progress]);

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Transferir datos</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cancelar
        </button>
      </header>

      <p className="wires-game__description">
        Mantén pulsado el botón hasta que la transferencia termine. Si lo sueltas, retrocede.
      </p>

      <div
        style={{
          height: 16,
          margin: '20px 0',
          borderRadius: 999,
          background: 'rgba(255,255,255,0.1)',
          overflow: 'hidden',
        }}
        role="progressbar"
        aria-valuenow={Math.round(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div style={{ height: '100%', width: `${progress}%`, background: '#70e1a1' }} />
      </div>

      {done ? (
        <p className="wires-game__message">¡Transferencia completada!</p>
      ) : (
        <button
          type="button"
          className="landing__button landing__button--primary"
          style={{ touchAction: 'none', userSelect: 'none' }}
          onPointerDown={() => setHolding(true)}
          onPointerUp={() => setHolding(false)}
          onPointerLeave={() => setHolding(false)}
          onPointerCancel={() => setHolding(false)}
          onContextMenu={(event) => event.preventDefault()}
        >
          {holding ? 'Transfiriendo…' : 'Mantén pulsado'}
        </button>
      )}
    </section>
  );
}

import { useEffect, useRef, useState } from 'react';
import { TASK_DURATION_FACTOR } from '../../config/game';

type RefuelGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

// Pulsaciones necesarias: 10 por defecto, escala con el factor de duración.
const TAPS_REQUIRED = 10 * TASK_DURATION_FACTOR;

export default function RefuelGame({ onComplete, onClose }: RefuelGameProps) {
  const [taps, setTaps] = useState(0);
  const notified = useRef(false);

  const done = taps >= TAPS_REQUIRED;
  const fuel = Math.round((taps / TAPS_REQUIRED) * 100);

  useEffect(() => {
    if (done && !notified.current) {
      notified.current = true;
      onComplete();
    }
  }, [done, onComplete]);

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Repostar</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cancelar
        </button>
      </header>

      <p className="wires-game__description">
        Pulsa "Transferir" para llenar el depósito hasta el 100%.
      </p>

      <div
        style={{
          height: 60,
          margin: '20px 0',
          borderRadius: 12,
          border: '2px solid rgba(255,255,255,0.2)',
          background: 'rgba(255,255,255,0.05)',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'flex-end',
        }}
        role="progressbar"
        aria-valuenow={fuel}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          style={{
            width: '100%',
            height: `${fuel}%`,
            background: '#facc15',
            transition: 'height 150ms ease',
          }}
        />
      </div>

      <p className="wires-game__progress">Combustible: {fuel}%</p>

      {done ? (
        <p className="wires-game__message">¡Depósito lleno!</p>
      ) : (
        <button
          type="button"
          className="landing__button landing__button--primary"
          onClick={() => setTaps((previous) => Math.min(TAPS_REQUIRED, previous + 1))}
        >
          Transferir
        </button>
      )}
    </section>
  );
}

import { useState } from 'react';

type RefuelGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const TARGET = 100;
const STEP = 10;

export default function RefuelGame({ onComplete, onClose }: RefuelGameProps) {
  const [fuel, setFuel] = useState(0);

  const done = fuel >= TARGET;

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Repostar</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cerrar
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
        aria-valuemax={TARGET}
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
        <>
          <p className="wires-game__message">¡Depósito lleno!</p>
          <button
            type="button"
            className="landing__button landing__button--primary"
            onClick={onComplete}
          >
            Completar tarea
          </button>
        </>
      ) : (
        <button
          type="button"
          className="landing__button landing__button--primary"
          onClick={() => setFuel((previous) => Math.min(TARGET, previous + STEP))}
        >
          Transferir
        </button>
      )}
    </section>
  );
}

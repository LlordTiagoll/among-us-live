import { useState } from 'react';

type StabilizeReactorGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const GAUGE_NAMES = ['A', 'B', 'C'];
const MAX_VALUE = 9;

function randomGauges(): { target: number[]; current: number[] } {
  const target = GAUGE_NAMES.map(() => Math.floor(Math.random() * (MAX_VALUE + 1)));
  // El punto de partida nunca coincide con el objetivo en ningún medidor.
  const current = target.map((value) => {
    let start = Math.floor(Math.random() * (MAX_VALUE + 1));
    while (start === value) start = Math.floor(Math.random() * (MAX_VALUE + 1));
    return start;
  });
  return { target, current };
}

export default function StabilizeReactorGame({ onComplete, onClose }: StabilizeReactorGameProps) {
  const [gauges] = useState(randomGauges);
  const [current, setCurrent] = useState<number[]>(gauges.current);

  const done = current.every((value, index) => value === gauges.target[index]);

  function adjust(index: number, step: number) {
    setCurrent((previous) =>
      previous.map((value, i) =>
        i === index ? Math.min(MAX_VALUE, Math.max(0, value + step)) : value,
      ),
    );
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Estabilizar reactor</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cerrar
        </button>
      </header>

      <p className="wires-game__description">
        Ajusta cada medidor al valor indicado en el panel.
      </p>

      <div style={{ display: 'grid', gap: 12, margin: '20px 0' }}>
        {GAUGE_NAMES.map((name, index) => {
          const ok = current[index] === gauges.target[index];
          return (
            <div
              key={name}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto',
                alignItems: 'center',
                gap: 8,
                padding: 12,
                borderRadius: 10,
                border: `1px solid ${ok ? '#70e1a1' : 'rgba(255,255,255,0.14)'}`,
              }}
            >
              <div>
                <strong>Medidor {name}</strong>
                <p style={{ margin: '4px 0 0', color: '#aaa', fontSize: 13 }}>
                  Objetivo: {gauges.target[index]} · Actual: {current[index]}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="wires-game__close" onClick={() => adjust(index, -1)} disabled={done}>▼</button>
                <button type="button" className="wires-game__close" onClick={() => adjust(index, 1)} disabled={done}>▲</button>
              </div>
            </div>
          );
        })}
      </div>

      {done ? (
        <>
          <p className="wires-game__message">¡Reactor estable!</p>
          <button
            type="button"
            className="landing__button landing__button--primary"
            onClick={onComplete}
          >
            Completar tarea
          </button>
        </>
      ) : (
        <p className="wires-game__progress">
          Medidores correctos: {current.filter((value, i) => value === gauges.target[i]).length}/{GAUGE_NAMES.length}
        </p>
      )}
    </section>
  );
}

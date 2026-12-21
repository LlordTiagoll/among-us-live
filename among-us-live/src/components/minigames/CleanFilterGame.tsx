import { useState } from 'react';

type CleanFilterGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const CELLS = 12;
const COLUMNS = 4;
const DIRTY_COUNT = 5;

function randomDirty(): boolean[] {
  const dirty = Array(CELLS).fill(false) as boolean[];
  let placed = 0;
  while (placed < DIRTY_COUNT) {
    const index = Math.floor(Math.random() * CELLS);
    if (!dirty[index]) {
      dirty[index] = true;
      placed++;
    }
  }
  return dirty;
}

export default function CleanFilterGame({ onComplete, onClose }: CleanFilterGameProps) {
  const [dirty, setDirty] = useState<boolean[]>(randomDirty);

  const remaining = dirty.filter(Boolean).length;
  const done = remaining === 0;

  function clean(index: number) {
    if (!dirty[index]) return;
    setDirty((previous) => previous.map((value, i) => (i === index ? false : value)));
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Limpiar filtro</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cerrar
        </button>
      </header>

      <p className="wires-game__description">
        Toca cada punto negro para retirar los residuos del filtro.
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 1fr))`,
          gap: 8,
          margin: '20px 0',
        }}
      >
        {dirty.map((isDirty, index) => (
          <button
            key={index}
            type="button"
            aria-label={isDirty ? 'Residuo' : 'Limpio'}
            onClick={() => clean(index)}
            disabled={!isDirty || done}
            style={{
              minHeight: 56,
              borderRadius: 10,
              border: '1px solid rgba(255,255,255,0.14)',
              background: isDirty ? '#2a2233' : 'rgba(112, 225, 161, 0.18)',
              color: '#fff',
              fontSize: 22,
            }}
          >
            {isDirty ? '●' : '✓'}
          </button>
        ))}
      </div>

      <p className="wires-game__progress">Residuos restantes: {remaining}</p>

      {done ? (
        <>
          <p className="wires-game__message">¡Filtro limpio!</p>
          <button
            type="button"
            className="landing__button landing__button--primary"
            onClick={onComplete}
          >
            Completar tarea
          </button>
        </>
      ) : null}
    </section>
  );
}

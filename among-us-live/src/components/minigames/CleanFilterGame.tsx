import { useEffect, useRef, useState } from 'react';
import { TASK_DURATION_FACTOR } from '../../config/game';

type CleanFilterGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const COLUMNS = 4;
// Residuos a retirar: 5 por defecto, escala con el factor de duración.
const DIRTY_COUNT = 5 * TASK_DURATION_FACTOR;
// Celdas del filtro: al menos 12 y siempre múltiplo de las columnas.
const CELLS = Math.ceil(Math.max(12, DIRTY_COUNT * 2) / COLUMNS) * COLUMNS;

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
  const notified = useRef(false);

  const remaining = dirty.filter(Boolean).length;
  const done = remaining === 0;

  useEffect(() => {
    if (done && !notified.current) {
      notified.current = true;
      onComplete();
    }
  }, [done, onComplete]);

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
          Cancelar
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

      {done && <p className="wires-game__message">¡Filtro limpio!</p>}
    </section>
  );
}

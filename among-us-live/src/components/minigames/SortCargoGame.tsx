import { useState } from 'react';

type SortCargoGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const ITEMS = [
  { id: 'food', label: 'Comida' },
  { id: 'tools', label: 'Herramientas' },
  { id: 'medicine', label: 'Medicina' },
  { id: 'fuel', label: 'Combustible' },
];

export default function SortCargoGame({ onComplete, onClose }: SortCargoGameProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [placed, setPlaced] = useState<string[]>([]);
  const [message, setMessage] = useState('Selecciona un suministro y luego su compartimento.');

  const done = placed.length === ITEMS.length;

  function handleItem(id: string) {
    if (done || placed.includes(id)) return;
    setSelected(id);
    setMessage('Ahora elige el compartimento correcto.');
  }

  function handleBin(id: string) {
    if (done) return;
    if (!selected) {
      setMessage('Primero selecciona un suministro.');
      return;
    }
    if (selected !== id) {
      setSelected(null);
      setMessage('Ese suministro no va ahí. Inténtalo de nuevo.');
      return;
    }
    setPlaced([...placed, id]);
    setSelected(null);
    setMessage(placed.length + 1 === ITEMS.length ? '¡Todo clasificado!' : '¡Correcto!');
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Clasificar suministros</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cerrar
        </button>
      </header>

      <div className="wires-game__panels">
        <div className="wires-game__panel">
          <h3>Suministros</h3>
          {ITEMS.filter((item) => !placed.includes(item.id)).map((item) => (
            <button
              key={item.id}
              type="button"
              className={`wires-game__wire ${selected === item.id ? 'wires-game__wire--selected' : ''}`}
              onClick={() => handleItem(item.id)}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="wires-game__panel">
          <h3>Compartimentos</h3>
          {ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`wires-game__wire ${placed.includes(item.id) ? 'wires-game__wire--done' : ''}`}
              onClick={() => handleBin(item.id)}
              disabled={placed.includes(item.id)}
            >
              <span>{item.label}</span>
              {placed.includes(item.id) && <span>✓</span>}
            </button>
          ))}
        </div>
      </div>

      <p className="wires-game__message" aria-live="polite">{message}</p>

      {done && (
        <button
          type="button"
          className="landing__button landing__button--primary"
          onClick={onComplete}
        >
          Completar tarea
        </button>
      )}
    </section>
  );
}

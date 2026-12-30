import { useEffect, useRef, useState } from 'react';
import { TASK_DURATION_FACTOR } from '../../config/game';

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

// Rondas de clasificación: 1 por defecto, escala con el factor de duración.
const ROUNDS = TASK_DURATION_FACTOR;

export default function SortCargoGame({ onComplete, onClose }: SortCargoGameProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [placed, setPlaced] = useState<string[]>([]);
  const [round, setRound] = useState(1);
  const [message, setMessage] = useState('Selecciona un suministro y luego su compartimento.');
  const notified = useRef(false);

  const roundDone = placed.length === ITEMS.length;
  const done = roundDone && round >= ROUNDS;

  useEffect(() => {
    if (done && !notified.current) {
      notified.current = true;
      onComplete();
    }
  }, [done, onComplete]);

  // Pasa a la siguiente ronda cuando se clasifica todo.
  useEffect(() => {
    if (roundDone && !done) {
      const timeout = window.setTimeout(() => {
        setRound((previous) => previous + 1);
        setPlaced([]);
        setSelected(null);
        setMessage(`Ronda ${round + 1}/${ROUNDS}: vuelve a clasificar los suministros.`);
      }, 800);
      return () => window.clearTimeout(timeout);
    }
  }, [roundDone, done, round]);

  function handleItem(id: string) {
    if (roundDone || placed.includes(id)) return;
    setSelected(id);
    setMessage('Ahora elige el compartimento correcto.');
  }

  function handleBin(id: string) {
    if (roundDone) return;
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
          Cancelar
        </button>
      </header>

      <p className="wires-game__progress">Ronda {round}/{ROUNDS}</p>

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
    </section>
  );
}

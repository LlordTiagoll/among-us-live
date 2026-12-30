import { useEffect, useRef, useState } from 'react';
import { TASK_DURATION_FACTOR } from '../config/game';

type ConnectWiresGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const COLORS = [
  { id: 'red', name: 'Rojo', hex: '#ff626b' },
  { id: 'blue', name: 'Azul', hex: '#60a5fa' },
  { id: 'yellow', name: 'Amarillo', hex: '#facc15' },
  { id: 'green', name: 'Verde', hex: '#4ade80' },
];

// Rondas de cables: 1 por defecto, escala con el factor de duración.
const ROUNDS = TASK_DURATION_FACTOR;

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getColorName(colorId: string) {
  return COLORS.find((color) => color.id === colorId)?.name ?? colorId;
}

export default function ConnectWiresGame({
  onComplete,
  onClose,
}: ConnectWiresGameProps) {
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [connected, setConnected] = useState<string[]>([]);
  const [rightOrder, setRightOrder] = useState<string[]>(() => shuffle(COLORS.map((c) => c.id)));
  const [round, setRound] = useState(1);
  const [message, setMessage] = useState('Selecciona un cable para comenzar.');
  const [finished, setFinished] = useState(false);
  const notified = useRef(false);

  // Avisa una sola vez al terminar; la página se encarga de cerrar la pantalla.
  useEffect(() => {
    if (finished && !notified.current) {
      notified.current = true;
      onComplete();
    }
  }, [finished, onComplete]);

  function selectLeftWire(colorId: string) {
    if (finished || connected.includes(colorId)) return;

    setSelectedColor(colorId);
    setMessage(`Ahora selecciona el cable ${getColorName(colorId)}.`);
  }

  function selectRightWire(colorId: string) {
    if (finished || connected.includes(colorId)) return;

    if (!selectedColor) {
      setMessage('Primero selecciona un cable del panel izquierdo.');
      return;
    }

    if (selectedColor !== colorId) {
      setSelectedColor(null);
      setMessage('Conexión incorrecta. Inténtalo de nuevo.');
      return;
    }

    const newConnected = [...connected, colorId];
    setConnected(newConnected);
    setSelectedColor(null);

    if (newConnected.length === COLORS.length) {
      if (round >= ROUNDS) {
        setFinished(true);
        setMessage('¡Todos los cables están conectados!');
      } else {
        setRound(round + 1);
        setConnected([]);
        setRightOrder(shuffle(COLORS.map((c) => c.id)));
        setMessage(`Ronda ${round + 1}/${ROUNDS}: el panel ha cambiado.`);
      }
    } else {
      setMessage('¡Correcto! Selecciona el siguiente cable.');
    }
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Conectar cables</h2>
        </div>

        <button className="wires-game__close" onClick={onClose} type="button">
          Cancelar
        </button>
      </header>

      <p className="wires-game__description">
        Une cada cable de la izquierda con el cable del mismo color de la derecha. Ronda {round}/{ROUNDS}.
      </p>

      <div className="wires-game__panels">
        <div className="wires-game__panel">
          <h3>Panel A</h3>

          {COLORS.map((color) => (
            <button
              key={color.id}
              type="button"
              className={`wires-game__wire ${
                selectedColor === color.id ? 'wires-game__wire--selected' : ''
              } ${connected.includes(color.id) ? 'wires-game__wire--done' : ''}`}
              style={{ '--wire-color': color.hex } as React.CSSProperties}
              onClick={() => selectLeftWire(color.id)}
              disabled={connected.includes(color.id) || finished}
            >
              <span className="wires-game__dot" />
              <span>{color.name}</span>
              {connected.includes(color.id) && <span>✓</span>}
            </button>
          ))}
        </div>

        <div className="wires-game__panel">
          <h3>Panel B</h3>

          {rightOrder.map((colorId) => {
            const color = COLORS.find((item) => item.id === colorId)!;

            return (
              <button
                key={color.id}
                type="button"
                className={`wires-game__wire ${
                  connected.includes(color.id) ? 'wires-game__wire--done' : ''
                }`}
                style={{ '--wire-color': color.hex } as React.CSSProperties}
                onClick={() => selectRightWire(color.id)}
                disabled={connected.includes(color.id) || finished}
              >
                <span className="wires-game__dot" />
                <span>{color.name}</span>
                {connected.includes(color.id) && <span>✓</span>}
              </button>
            );
          })}
        </div>
      </div>

      <p className="wires-game__message" aria-live="polite">
        {message}
      </p>

      <p className="wires-game__progress">
        Conexiones correctas: {connected.length}/{COLORS.length}
      </p>
    </section>
  );
}

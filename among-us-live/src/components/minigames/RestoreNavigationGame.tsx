import { useEffect, useRef, useState } from 'react';
import { TASK_DURATION_FACTOR } from '../../config/game';

type RestoreNavigationGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

// Puntos a conectar: 4 por defecto, escala con el factor de duración.
const POINTS = 4 * TASK_DURATION_FACTOR;

function shuffledNumbers(): number[] {
  const numbers = Array.from({ length: POINTS }, (_, index) => index + 1);
  for (let i = numbers.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
  }
  return numbers;
}

export default function RestoreNavigationGame({ onComplete, onClose }: RestoreNavigationGameProps) {
  const [board, setBoard] = useState<number[]>(shuffledNumbers);
  const [nextExpected, setNextExpected] = useState(1);
  const [message, setMessage] = useState('Une los puntos en orden, del 1 al ' + POINTS + '.');
  const notified = useRef(false);

  const done = nextExpected > POINTS;
  const columns = POINTS <= 4 ? 2 : 3;

  useEffect(() => {
    if (done && !notified.current) {
      notified.current = true;
      onComplete();
    }
  }, [done, onComplete]);

  function handlePoint(value: number) {
    if (done) return;

    if (value !== nextExpected) {
      setMessage('Ruta incorrecta. La ruta se reinicia.');
      setNextExpected(1);
      setBoard(shuffledNumbers());
      return;
    }

    setNextExpected(value + 1);
    setMessage(value === POINTS ? '¡Ruta restablecida!' : `Punto ${value} conectado.`);
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Restaurar navegación</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cancelar
        </button>
      </header>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gap: 12,
          margin: '20px 0',
        }}
      >
        {board.map((value, index) => {
          const connected = value < nextExpected;
          return (
            <button
              key={index}
              type="button"
              onClick={() => handlePoint(value)}
              disabled={connected || done}
              style={{
                minHeight: 72,
                borderRadius: 999,
                border: '2px solid rgba(255,255,255,0.2)',
                background: connected ? '#70e1a1' : 'rgba(255,255,255,0.06)',
                color: connected ? '#000' : '#fff',
                fontSize: 22,
                fontWeight: 800,
              }}
            >
              {value}
            </button>
          );
        })}
      </div>

      <p className="wires-game__message" aria-live="polite">{message}</p>
    </section>
  );
}

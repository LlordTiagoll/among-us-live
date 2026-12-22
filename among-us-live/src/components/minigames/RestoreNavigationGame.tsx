import { useState } from 'react';

type RestoreNavigationGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const POINTS = 4;

// Reparte los números 1 a 4 en posiciones aleatorias del tablero.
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
  const [message, setMessage] = useState('Une los puntos en orden, del 1 al 4.');

  const done = nextExpected > POINTS;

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
          Cerrar
        </button>
      </header>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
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

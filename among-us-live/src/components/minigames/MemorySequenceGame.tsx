import { useEffect, useRef, useState } from 'react';
import { TASK_DURATION_FACTOR } from '../../config/game';

type MemorySequenceGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const PADS = [
  { id: 0, name: 'Rojo', hex: '#ff626b' },
  { id: 1, name: 'Azul', hex: '#60a5fa' },
  { id: 2, name: 'Amarillo', hex: '#facc15' },
  { id: 3, name: 'Verde', hex: '#4ade80' },
];

// Longitud de la secuencia: 4 por defecto, escala con el factor de duración.
const SEQUENCE_LENGTH = 4 * TASK_DURATION_FACTOR;
const STEP_MS = 700;

function randomSequence(): number[] {
  return Array.from({ length: SEQUENCE_LENGTH }, () =>
    Math.floor(Math.random() * PADS.length),
  );
}

export default function MemorySequenceGame({ onComplete, onClose }: MemorySequenceGameProps) {
  const [sequence, setSequence] = useState<number[]>([]);
  const [input, setInput] = useState<number[]>([]);
  const [showing, setShowing] = useState(false);
  const [lit, setLit] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState('Memoriza la secuencia.');
  const notified = useRef(false);

  useEffect(() => {
    if (done && !notified.current) {
      notified.current = true;
      onComplete();
    }
  }, [done, onComplete]);

  function startRound() {
    setSequence(randomSequence());
    setInput([]);
    setShowing(true);
  }

  // Empieza la primera ronda al abrir el minijuego.
  useEffect(() => {
    startRound();
  }, []);

  // Muestra la secuencia iluminándola paso a paso.
  useEffect(() => {
    if (!showing || sequence.length === 0) return;

    const timers: number[] = [];

    sequence.forEach((padId, index) => {
      timers.push(window.setTimeout(() => setLit(padId), index * STEP_MS + 300));
      timers.push(window.setTimeout(() => setLit(null), index * STEP_MS + 300 + STEP_MS / 2));
    });

    timers.push(
      window.setTimeout(() => {
        setShowing(false);
        setMessage('Ahora repite la secuencia.');
      }, sequence.length * STEP_MS + 400),
    );

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [sequence, showing]);

  function handlePad(padId: number) {
    if (showing || done) return;

    const nextInput = [...input, padId];
    const position = nextInput.length - 1;

    if (nextInput[position] !== sequence[position]) {
      setMessage('Secuencia incorrecta. Mira de nuevo.');
      startRound();
      return;
    }

    if (nextInput.length === sequence.length) {
      setDone(true);
      setInput(nextInput);
      setMessage('¡Secuencia correcta!');
      return;
    }

    setInput(nextInput);
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Secuencia de memoria</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cancelar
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
        {PADS.map((pad) => (
          <button
            key={pad.id}
            type="button"
            aria-label={pad.name}
            onClick={() => handlePad(pad.id)}
            disabled={showing || done}
            style={{
              minHeight: 88,
              borderRadius: 14,
              border: '2px solid rgba(255,255,255,0.15)',
              background: pad.hex,
              opacity: lit === pad.id ? 1 : 0.35,
              transform: lit === pad.id ? 'scale(1.04)' : 'scale(1)',
              transition: 'opacity 150ms ease, transform 150ms ease',
            }}
          />
        ))}
      </div>

      <p className="wires-game__message" aria-live="polite">
        {message}
      </p>

      <p className="wires-game__progress">
        Pasos: {input.length}/{SEQUENCE_LENGTH}
      </p>
    </section>
  );
}

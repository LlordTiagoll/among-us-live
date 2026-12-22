import { useEffect, useRef, useState } from 'react';

type ScanGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const REQUIRED_HITS = 3;
const TARGET_START = 0.4;
const TARGET_END = 0.6;
const CYCLE_MS = 1600;

export default function ScanGame({ onComplete, onClose }: ScanGameProps) {
  const [position, setPosition] = useState(0);
  const [hits, setHits] = useState(0);
  const [message, setMessage] = useState('Pulsa "Escanear" cuando la línea esté en el centro. Son 3 aciertos seguidos.');
  const startTime = useRef(performance.now());

  const done = hits >= REQUIRED_HITS;

  useEffect(() => {
    if (done) return;

    let frame = 0;

    function tick(now: number) {
      const cycle = ((now - startTime.current) % CYCLE_MS) / CYCLE_MS;
      setPosition(cycle < 0.5 ? cycle * 2 : 2 - cycle * 2);
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [done]);

  function handleScan() {
    if (done) return;

    if (position >= TARGET_START && position <= TARGET_END) {
      const next = hits + 1;
      setHits(next);
      setMessage(next >= REQUIRED_HITS ? '¡Escaneo completado!' : `Acierto ${next}/${REQUIRED_HITS}.`);
    } else {
      setHits(0);
      setMessage('Fallo: el contador se reinicia. Empieza de nuevo.');
    }
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Escaneo médico</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cerrar
        </button>
      </header>

      <div
        style={{
          position: 'relative',
          height: 40,
          margin: '24px 0 12px',
          borderRadius: 8,
          background: 'rgba(255,255,255,0.06)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${TARGET_START * 100}%`,
            width: `${(TARGET_END - TARGET_START) * 100}%`,
            background: 'rgba(96, 165, 250, 0.35)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `calc(${position * 100}% - 2px)`,
            width: 4,
            background: '#60a5fa',
          }}
        />
      </div>

      <p className="wires-game__progress">Aciertos: {hits}/{REQUIRED_HITS}</p>
      <p className="wires-game__message" aria-live="polite">{message}</p>

      {done ? (
        <button
          type="button"
          className="landing__button landing__button--primary"
          onClick={onComplete}
        >
          Completar tarea
        </button>
      ) : (
        <button
          type="button"
          className="landing__button landing__button--primary"
          onClick={handleScan}
        >
          Escanear
        </button>
      )}
    </section>
  );
}

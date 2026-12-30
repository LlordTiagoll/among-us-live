import { useEffect, useRef, useState } from 'react';
import { TASK_DURATION_FACTOR } from '../../config/game';

type CalibrateGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

// Zona correcta, en proporción de 0 a 1 de la barra.
const TARGET_START = 0.42;
const TARGET_END = 0.58;
// Aciertos seguidos necesarios: escala con el factor de duración.
const REQUIRED_HITS = TASK_DURATION_FACTOR;
const CYCLE_MS = 2000;

export default function CalibrateGame({ onComplete, onClose }: CalibrateGameProps) {
  const [position, setPosition] = useState(0);
  const [hits, setHits] = useState(0);
  const [message, setMessage] = useState('Pulsa "Detener" cuando el indicador esté en la zona verde.');
  const startTime = useRef(performance.now());
  const notified = useRef(false);

  const done = hits >= REQUIRED_HITS;

  useEffect(() => {
    if (done && !notified.current) {
      notified.current = true;
      onComplete();
    }
  }, [done, onComplete]);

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

  function handleStop() {
    if (done) return;

    if (position >= TARGET_START && position <= TARGET_END) {
      const next = hits + 1;
      setHits(next);
      setMessage(next >= REQUIRED_HITS ? '¡Calibración correcta!' : `Acierto ${next}/${REQUIRED_HITS}. Sigue.`);
    } else {
      setHits(0);
      setMessage('Fuera de la zona. El contador se reinicia.');
    }
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Calibrar sistema</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cancelar
        </button>
      </header>

      <div
        style={{
          position: 'relative',
          height: 36,
          margin: '24px 0 12px',
          borderRadius: 999,
          background: 'rgba(255,255,255,0.08)',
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
            background: 'rgba(112, 225, 161, 0.35)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `calc(${position * 100}% - 3px)`,
            width: 6,
            background: '#fff',
            borderRadius: 3,
          }}
        />
      </div>

      <p className="wires-game__progress">
        Aciertos seguidos: {hits}/{REQUIRED_HITS}
      </p>
      <p className="wires-game__message" aria-live="polite">
        {message}
      </p>

      {!done && (
        <button
          type="button"
          className="landing__button landing__button--primary"
          onClick={handleStop}
        >
          Detener
        </button>
      )}
    </section>
  );
}

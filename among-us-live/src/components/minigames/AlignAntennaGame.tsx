import { useEffect, useRef, useState } from 'react';
import { TASK_DURATION_FACTOR } from '../../config/game';

type AlignAntennaGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

const MIN = 0;
const MAX = 100;
// Precisión: con factor 1 basta con ±2 MHz; con factor 3 o más hay que dar en el valor exacto.
const TOLERANCE = Math.max(0, 3 - TASK_DURATION_FACTOR);

function randomTarget(): number {
  // Evita frecuencias demasiado cercanas al inicio para que haya que ajustar.
  return 15 + Math.floor(Math.random() * 71);
}

export default function AlignAntennaGame({ onComplete, onClose }: AlignAntennaGameProps) {
  const [target] = useState<number>(randomTarget);
  const [frequency, setFrequency] = useState(50);
  const notified = useRef(false);

  const done = Math.abs(frequency - target) <= TOLERANCE;
  // Señal de 0 a 100: cuanto más cerca de la frecuencia correcta, más fuerte.
  const signal = Math.max(0, 100 - Math.abs(frequency - target) * 4);

  useEffect(() => {
    if (done && !notified.current) {
      notified.current = true;
      onComplete();
    }
  }, [done, onComplete]);

  function adjust(step: number) {
    setFrequency((previous) => Math.min(MAX, Math.max(MIN, previous + step)));
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Alinear antena</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cancelar
        </button>
      </header>

      <p className="wires-game__description">
        Ajusta la frecuencia hasta que la señal esté al máximo{TOLERANCE > 0 ? ` (margen de ±${TOLERANCE} MHz)` : ' (valor exacto)'}.
      </p>

      <div
        style={{
          height: 16,
          margin: '20px 0',
          borderRadius: 999,
          background: 'rgba(255,255,255,0.1)',
          overflow: 'hidden',
        }}
        role="progressbar"
        aria-label="Intensidad de la señal"
        aria-valuenow={signal}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div style={{ height: '100%', width: `${signal}%`, background: '#60a5fa' }} />
      </div>

      <p className="wires-game__progress">Frecuencia: {frequency} MHz</p>

      {done ? (
        <p className="wires-game__message">¡Señal alineada!</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          <button type="button" className="landing__button landing__button--secondary" onClick={() => adjust(-5)}>− 5</button>
          <button type="button" className="landing__button landing__button--secondary" onClick={() => adjust(-1)}>− 1</button>
          <button type="button" className="landing__button landing__button--secondary" onClick={() => adjust(1)}>+ 1</button>
          <button type="button" className="landing__button landing__button--secondary" onClick={() => adjust(5)}>+ 5</button>
        </div>
      )}
    </section>
  );
}

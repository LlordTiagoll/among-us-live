import { useEffect, useRef, useState } from 'react';
import { TASK_DURATION_FACTOR } from '../../config/game';

type PowerRoutingGameProps = {
  onComplete: () => void;
  onClose: () => void;
};

// Interruptores: 4 por defecto, escala con el factor de duración.
const SWITCHES = 4 * TASK_DURATION_FACTOR;

function randomTarget(): boolean[] {
  // Nunca todos apagados ni todos encendidos, para que tenga sentido ajustarlos.
  let target: boolean[];
  do {
    target = Array.from({ length: SWITCHES }, () => Math.random() < 0.5);
  } while (target.every(Boolean) || target.every((value) => !value));
  return target;
}

export default function PowerRoutingGame({ onComplete, onClose }: PowerRoutingGameProps) {
  const [target] = useState<boolean[]>(randomTarget);
  const [switches, setSwitches] = useState<boolean[]>(() => Array(SWITCHES).fill(false));
  const notified = useRef(false);

  const done = switches.every((value, index) => value === target[index]);

  useEffect(() => {
    if (done && !notified.current) {
      notified.current = true;
      onComplete();
    }
  }, [done, onComplete]);

  function toggle(index: number) {
    if (done) return;
    setSwitches((previous) =>
      previous.map((value, i) => (i === index ? !value : value)),
    );
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Distribuir energía</h2>
        </div>
        <button className="wires-game__close" type="button" onClick={onClose}>
          Cancelar
        </button>
      </header>

      <p className="wires-game__description">
        Enciende o apaga los interruptores hasta que coincidan con el panel de objetivo.
      </p>

      <div style={{ display: 'grid', gap: 8, margin: '20px 0' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ width: 70, color: '#aaa', fontSize: 13 }}>Objetivo</span>
          {target.map((value, index) => (
            <span
              key={index}
              style={{
                flex: 1,
                minWidth: 48,
                textAlign: 'center',
                padding: '8px 0',
                borderRadius: 8,
                background: value ? '#facc15' : 'rgba(255,255,255,0.08)',
                color: value ? '#000' : '#aaa',
                fontWeight: 700,
              }}
            >
              {value ? 'ON' : 'OFF'}
            </span>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ width: 70, color: '#aaa', fontSize: 13 }}>Tuyo</span>
          {switches.map((value, index) => (
            <button
              key={index}
              type="button"
              onClick={() => toggle(index)}
              disabled={done}
              aria-pressed={value}
              style={{
                flex: 1,
                minWidth: 48,
                minHeight: 44,
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.2)',
                background: value ? '#70e1a1' : 'rgba(255,255,255,0.05)',
                color: value ? '#000' : '#fff',
                fontWeight: 700,
              }}
            >
              {value ? 'ON' : 'OFF'}
            </button>
          ))}
        </div>
      </div>

      {done && <p className="wires-game__message">¡Energía distribuida!</p>}
    </section>
  );
}

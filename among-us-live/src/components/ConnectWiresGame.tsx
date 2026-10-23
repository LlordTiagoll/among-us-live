
import { useState } from 'react';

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

const RIGHT_ORDER = ['green', 'red', 'yellow', 'blue'];

export default function ConnectWiresGame({
  onComplete,
  onClose,
}: ConnectWiresGameProps) {
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [connected, setConnected] = useState<string[]>([]);
  const [message, setMessage] = useState('Selecciona un cable para comenzar.');
  const [finished, setFinished] = useState(false);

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
      setFinished(true);
      setMessage('¡Todos los cables están conectados!');
    } else {
      setMessage('¡Correcto! Selecciona el siguiente cable.');
    }
  }

  function getColorName(colorId: string) {
    return COLORS.find((color) => color.id === colorId)?.name ?? colorId;
  }

  return (
    <section className="wires-game">
      <header className="wires-game__header">
        <div>
          <p className="landing__eyebrow">MINIJUEGO</p>
          <h2>Conectar cables</h2>
        </div>

        <button
          className="wires-game__close"
          onClick={onClose}
          type="button"
        >
          Cerrar
        </button>
      </header>

      <p className="wires-game__description">
        Une cada cable de la izquierda con el cable del mismo color
        de la derecha.
      </p>

      <div className="wires-game__panels">
        <div className="wires-game__panel">
          <h3>Panel A</h3>

          {COLORS.map((color) => (
            <button
              key={color.id}
              type="button"
              className={`wires-game__wire ${
                selectedColor === color.id
                  ? 'wires-game__wire--selected'
                  : ''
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

          {RIGHT_ORDER.map((colorId) => {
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

      {finished && (
        <button
          className="landing__button landing__button--primary"
          type="button"
          onClick={onComplete}
        >
          Completar tarea
        </button>
      )}

      <p className="wires-game__progress">
        Conexiones correctas: {connected.length}/{COLORS.length}
      </p>
    </section>
  );
}

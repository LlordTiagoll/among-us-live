import { useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { socket, type Room } from '../services/socket';

type ResultsState = {
  winner?: 'crewmates' | 'impostor';
  reason?: 'tasks' | 'elimination';
  roomCode?: string;
};

function getReasonText(winner: 'crewmates' | 'impostor', reason?: 'tasks' | 'elimination'): string {
  if (reason === 'tasks') {
    return 'La tripulación completó todas las tareas.';
  }
  if (winner === 'crewmates') {
    return 'La tripulación descubrió y expulsó o eliminó al último impostor.';
  }
  return 'El impostor igualó o superó en número a la tripulación.';
}

export default function ResultsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const result = (location.state ?? {}) as ResultsState;
  const [error, setError] = useState('');
  // Guardamos la última sala recibida para pasarla al lobby sin esperar a una nueva actualización.
  const latestRoom = useRef<Room | null>(null);

  const hasResult = Boolean(result.winner);
  const crewWon = result.winner === 'crewmates';

  useEffect(() => {
    function handleSessionUpdated(room: Room) {
      if (room.code === result.roomCode) {
        latestRoom.current = room;
      }
    }

    function handleGameRestarted() {
      navigate('/lobby', {
        state: {
          roomCode: result.roomCode,
          playerId: socket.id,
          room: latestRoom.current,
        },
      });
    }

    socket.on('sessionUpdated', handleSessionUpdated);
    socket.on('gameRestarted', handleGameRestarted);
    return () => {
      socket.off('sessionUpdated', handleSessionUpdated);
      socket.off('gameRestarted', handleGameRestarted);
    };
  }, [navigate, result.roomCode]);

  function handleBackToHome() {
    // Sale de la sala en el servidor para que el jugador no quede ligado a una partida terminada.
    socket.emit('leaveSession');
    navigate('/');
  }

  function handlePlayAgain() {
    setError('');
    socket.emit('restartGame', (response) => {
      if (!response.ok) {
        setError(response.message);
      }
    });
  }

  return (
    <main className="landing">
      <section className="lobby">
        <p className="landing__eyebrow">FIN DE LA PARTIDA</p>

        <h1 className="lobby__title">
          {!hasResult
            ? 'Resultado no disponible'
            : crewWon
              ? '¡Victoria de la tripulación!'
              : '¡Victoria del impostor!'}
        </h1>

        <p className="lobby__description">
          {!hasResult
            ? 'Inicia o termina una partida para consultar sus resultados.'
            : getReasonText(result.winner!, result.reason)}
        </p>

        {result.roomCode && (
          <p className="lobby__waiting">Sala: {result.roomCode}</p>
        )}

        {error && (
          <p className="landing__error" role="alert">
            {error}
          </p>
        )}

        {hasResult && result.roomCode && (
          <button
            className="landing__button landing__button--primary"
            onClick={handlePlayAgain}
            type="button"
          >
            Jugar otra vez
          </button>
        )}

        <button
          className="landing__button landing__button--secondary"
          onClick={handleBackToHome}
          type="button"
        >
          Volver al inicio
        </button>
      </section>
    </main>
  );
}

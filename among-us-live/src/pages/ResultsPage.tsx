import { useLocation, useNavigate } from 'react-router-dom';
import { socket } from '../services/socket';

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

  const hasResult = Boolean(result.winner);
  const crewWon = result.winner === 'crewmates';

  function handleBackToHome() {
    // Sale de la sala en el servidor para que el jugador no quede ligado a una partida terminada.
    socket.emit('leaveSession');
    navigate('/');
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

        <button
          className="landing__button landing__button--primary"
          onClick={handleBackToHome}
          type="button"
        >
          Volver al inicio
        </button>
      </section>
    </main>
  );
}

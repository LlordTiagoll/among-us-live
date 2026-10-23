
import { useLocation, useNavigate } from 'react-router-dom';

type ResultsState = {
  winner?: 'crewmates' | 'impostor';
  reason?: 'tasks' | 'elimination';
  roomCode?: string;
};

export default function ResultsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const result = (location.state ?? {}) as ResultsState;

  const hasResult = Boolean(result.winner);
  const crewWon = result.winner === 'crewmates';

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
            : result.reason === 'tasks'
              ? 'La tripulación completó todas las tareas.'
              : 'La partida ha terminado.'}
        </p>

        {result.roomCode && (
          <p className="lobby__waiting">
            Sala: {result.roomCode}
          </p>
        )}

        <button
          className="landing__button landing__button--primary"
          onClick={() => navigate('/')}
          type="button"
        >
          Volver al inicio
        </button>
      </section>
    </main>
  );
}

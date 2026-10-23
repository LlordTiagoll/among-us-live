import { useLocation, useNavigate } from 'react-router-dom';
import type { Role } from '../services/socket';
import { socket } from '../services/socket';
import type { PlayerTask } from '../services/taskTypes';
import ConnectWiresGame from '../components/ConnectWiresGame';
import { useEffect, useState } from 'react';


type GameState = {
  nickname?: string;
  roomCode?: string;
  playerId?: string;
  role?: Role;
  tasks?: PlayerTask[];
};


export default function GamePage() {
  function handleGameEnded(data: {
    winner: 'crewmates' | 'impostor';
    reason: 'tasks' | 'elimination';
  }) {
    navigate('/results', {
      state: {
        winner: data.winner,
        reason: data.reason,
        roomCode: state.roomCode,
      },
    });
  }
  const [globalProgress, setGlobalProgress] = useState({
    completed: 0,
    total: 0,
  });
  const [victimWristbandId, setVictimWristbandId] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state ?? {}) as GameState;
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [playerTasks, setPlayerTasks] = useState(
    state.tasks ?? [],
  );

  useEffect(() => {
    function handlePlayerEliminated(data: {
      playerId: string;
      nickname: string;
    }) {
      window.alert(`${data.nickname} ha sido eliminado.`);
    }

    function handleTaskCompleted(data: {
      taskId: string;
      tasks: import('../services/taskTypes').PlayerTask[];
    }) {
      setPlayerTasks(data.tasks);
      setActiveTaskId(null);
    }

    function handleTaskError(message: string) {
      window.alert(message);
    }
    function handleTaskProgress(data: {
      completed: number;
      total: number;
    }) {
      setGlobalProgress(data);
    }
    socket.on('taskCompleted', handleTaskCompleted);
    socket.on('taskError', handleTaskError);
    socket.on('taskProgressUpdated', handleTaskProgress);
    socket.on('gameEnded', handleGameEnded);
    socket.on('playerEliminated', handlePlayerEliminated);

    return () => {
      socket.off('taskCompleted', handleTaskCompleted);
      socket.off('taskError', handleTaskError);
      socket.off('taskProgressUpdated', handleTaskProgress);
      socket.off('gameEnded', handleGameEnded);
      socket.off('playerEliminated', handlePlayerEliminated);
    };
  }, []);

  
  const activeTask = state.tasks?.find(
  (task) => task.id === activeTaskId,
  );

  function completeTask() {
    if (!activeTaskId) return;

    socket.emit('completeTask', activeTaskId);
  }
  if (!state.role) {
    return (
      <main className="landing">
        <section className="lobby">
          <h1 className="lobby__title">Partida no disponible</h1>
          <p className="lobby__description">
            Entra en una sala e inicia una partida para ver tu rol.
          </p>

          <button
            className="landing__button landing__button--primary"
            onClick={() => navigate('/')}
          >
            Volver al inicio
          </button>
        </section>
      </main>
    );
  }

  const isImpostor = state.role === 'impostor';
  const tasks = playerTasks;
  const completedTasks = tasks.filter(
      (task) => task.completed,
    ).length;

  return (
    <main className="landing">
      <section className="lobby">
        <p className="landing__eyebrow">PARTIDA EN CURSO</p>

        <h1 className="lobby__title">
          Hola, {state.nickname ?? 'jugador'}
        </h1>

        <p className="lobby__description">
          Tu rol es:
        </p>

        <h2
          className="lobby__title"
          style={{
            color: isImpostor ? '#ff626b' : '#70e1a1',
          }}
        >
          {isImpostor ? 'IMPOSTOR' : 'TRIPULANTE'}
        </h2>

        <p className="lobby__description">
          {isImpostor
            ? 'Infiltra la tripulación y evita que descubran tu identidad.'
            : 'Completa tus tareas y descubre quién es el impostor.'}
        </p>
        {isImpostor && (
        <section className="game-tasks">
          <h2>Eliminación de prueba</h2>

          <p className="lobby__description">
            Introduce el identificador de la pulsera registrada
            del jugador que quieres eliminar.
          </p>

          <input
            type="text"
            value={victimWristbandId}
            onChange={(event) =>
              setVictimWristbandId(event.target.value)
            }
            placeholder="Identificador de la pulsera"
          />

          <button
            type="button"
            className="landing__button landing__button--primary"
            disabled={!victimWristbandId.trim()}
            onClick={() => {
              socket.emit('eliminatePlayer', victimWristbandId);
              setVictimWristbandId('');
            }}
          >
            Eliminar jugador
          </button>
        </section>
      )}
        {!isImpostor && (
        <section className="game-progress">
          <div className="game-progress__header">
            <strong>Progreso de la tripulación</strong>
            <span>
              {globalProgress.completed}/{globalProgress.total}
            </span>
          </div>

          <div
            className="game-progress__track"
            role="progressbar"
            aria-label="Progreso global de tareas"
            aria-valuemin={0}
            aria-valuemax={globalProgress.total}
            aria-valuenow={globalProgress.completed}
          >
            <div
              className="game-progress__fill"
              style={{
                width: `${
                  globalProgress.total > 0
                    ? (globalProgress.completed / globalProgress.total) * 100
                    : 0
                }%`,
              }}
            />
          </div>
        </section>
        )}
        {!isImpostor && (
          <section className="game-tasks">
            <div className="lobby__section-heading">
              <h2>Mis tareas</h2>
              <span>
                {completedTasks}/{tasks.length}
              </span>
            </div>

            <div className="game-tasks__list">
              {tasks.map((task) => (
                <article className="game-tasks__item" key={task.id}>
                  <div>
                    <strong>{task.title}</strong>
                    <p>{task.description}</p>
                  </div>

                  {task.completed ? (
                      <span className="lobby__tag lobby__tag--registered">
                        Completada
                      </span>
                    ) : task.type === 'connect-wires' ? (
                      <button
                        type="button"
                        className="landing__button landing__button--primary"
                        onClick={() => setActiveTaskId(task.id)}
                      >
                        Jugar
                      </button>
                    ) : (
                      <span className="lobby__tag lobby__tag--pending">
                        Próximamente
                      </span>
                    )}
                </article>
              ))}
            </div>
            {activeTask?.type === 'connect-wires' && (
              <ConnectWiresGame
                onClose={() => setActiveTaskId(null)}
                onComplete={completeTask}
              />
            )}

          </section>
        )}

        <p className="lobby__waiting">
          Sala: {state.roomCode}
        </p>
      </section>
    </main>
  );
}
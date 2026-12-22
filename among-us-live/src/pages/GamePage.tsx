import { useLocation, useNavigate } from 'react-router-dom';
import {
  socket,
  type MeetingEnded,
  type MeetingStarted,
  type Role,
  type Room,
} from '../services/socket';
import type { PlayerTask } from '../services/taskTypes';
import ConnectWiresGame from '../components/ConnectWiresGame';
import CalibrateGame from '../components/minigames/CalibrateGame';
import MemorySequenceGame from '../components/minigames/MemorySequenceGame';
import UploadDataGame from '../components/minigames/UploadDataGame';
import RefuelGame from '../components/minigames/RefuelGame';
import SortCargoGame from '../components/minigames/SortCargoGame';
import ScanGame from '../components/minigames/ScanGame';
import AlignAntennaGame from '../components/minigames/AlignAntennaGame';
import StabilizeReactorGame from '../components/minigames/StabilizeReactorGame';
import CleanFilterGame from '../components/minigames/CleanFilterGame';
import PowerRoutingGame from '../components/minigames/PowerRoutingGame';
import RestoreNavigationGame from '../components/minigames/RestoreNavigationGame';
import MeetingScreen from '../components/MeetingScreen';
import ImpostorDrawer from '../components/ImpostorDrawer';
import { useEffect, useState } from 'react';

type GameState = {
  nickname?: string;
  roomCode?: string;
  playerId?: string;
  role?: Role;
  tasks?: PlayerTask[];
};

type Notice = {
  text: string;
  tone: 'info' | 'error';
};

const NOTICE_DURATION_MS = 3500;

// Debe coincidir con las tareas del catálogo del servidor, que ya tienen minijuego.
const PLAYABLE_TASK_TYPES = [
  'connect-wires',
  'calibrate',
  'sort-cargo',
  'memory-sequence',
  'scan',
  'refuel',
  'align-antenna',
  'upload-data',
  'stabilize-reactor',
  'clean-filter',
  'power-routing',
  'restore-navigation',
];

export default function GamePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state ?? {}) as GameState;
  const myId = state.playerId ?? '';
  // El rol solo se usa para habilitar controles; nunca se muestra en pantalla.
  const isImpostor = state.role === 'impostor';

  const [globalProgress, setGlobalProgress] = useState({ completed: 0, total: 0 });
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [playerTasks, setPlayerTasks] = useState(state.tasks ?? []);

  const [isAlive, setIsAlive] = useState(true);
  const [meetingUsed, setMeetingUsed] = useState(false);
  const [meetingActive, setMeetingActive] = useState(false);
  const [meeting, setMeeting] = useState<MeetingStarted | null>(null);
  const [meetingResult, setMeetingResult] = useState<MeetingEnded | null>(null);
  const [voteProgress, setVoteProgress] = useState({ voted: 0, total: 0 });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [disconnectedNicknames, setDisconnectedNicknames] = useState<string[]>([]);
  const [aliveCount, setAliveCount] = useState(0);

  function showNotice(text: string, tone: Notice['tone'] = 'error') {
    setNotice({ text, tone });
  }

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), NOTICE_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    function handleSessionUpdated(room: Room) {
      const me = room.players.find((player) => player.id === myId);
      if (me) setIsAlive(me.isAlive);
      setMeetingUsed(room.usedMeetingIds.includes(myId));
      setMeetingActive(room.meetingActive);

      const alivePlayers = room.players.filter((player) => player.isAlive);
      setAliveCount(alivePlayers.length);
      setDisconnectedNicknames(
        alivePlayers
          .filter((player) => !player.connected)
          .map((player) => player.nickname),
      );
    }

    function handlePlayerEliminated(data: { playerId: string; nickname: string }) {
      if (data.playerId === myId) setIsAlive(false);
      setNotice({ text: `${data.nickname} ha sido eliminado.`, tone: 'info' });
    }

    function handleGameEnded(data: {
      winner: 'crewmates' | 'impostor';
      reason: 'tasks' | 'elimination';
    }) {
      navigate('/results', {
        state: { winner: data.winner, reason: data.reason, roomCode: state.roomCode },
      });
    }

    function handleMeetingStarted(data: MeetingStarted) {
      setMeetingResult(null);
      setMeeting(data);
      setVoteProgress({ voted: 0, total: data.candidates.length });
    }

    function handleMeetingVoteProgress(data: { voted: number; total: number }) {
      setVoteProgress(data);
    }

    function handleMeetingEnded(data: MeetingEnded) {
      setMeeting(null);
      setMeetingResult(data);
      if (data.ejectedId === myId) setIsAlive(false);
    }

    function handleTaskCompleted(data: { taskId: string; tasks: PlayerTask[] }) {
      setPlayerTasks(data.tasks);
      setActiveTaskId(null);
      setNotice({ text: 'Tarea completada.', tone: 'info' });
    }

    function handleTaskError(message: string) {
      setNotice({ text: message, tone: 'error' });
    }

    function handleTaskProgress(data: { completed: number; total: number }) {
      setGlobalProgress(data);
    }

    socket.on('sessionUpdated', handleSessionUpdated);
    socket.on('taskCompleted', handleTaskCompleted);
    socket.on('taskError', handleTaskError);
    socket.on('taskProgressUpdated', handleTaskProgress);
    socket.on('gameEnded', handleGameEnded);
    socket.on('playerEliminated', handlePlayerEliminated);
    socket.on('meetingStarted', handleMeetingStarted);
    socket.on('meetingVoteProgress', handleMeetingVoteProgress);
    socket.on('meetingEnded', handleMeetingEnded);

    return () => {
      socket.off('sessionUpdated', handleSessionUpdated);
      socket.off('taskCompleted', handleTaskCompleted);
      socket.off('taskError', handleTaskError);
      socket.off('taskProgressUpdated', handleTaskProgress);
      socket.off('gameEnded', handleGameEnded);
      socket.off('playerEliminated', handlePlayerEliminated);
      socket.off('meetingStarted', handleMeetingStarted);
      socket.off('meetingVoteProgress', handleMeetingVoteProgress);
      socket.off('meetingEnded', handleMeetingEnded);
    };
  }, [myId, navigate, state.roomCode]);

  const activeTask = playerTasks.find((task) => task.id === activeTaskId);

  function completeTask() {
    if (!activeTaskId) return;
    socket.emit('completeTask', activeTaskId);
  }

  function closeTask() {
    setActiveTaskId(null);
  }

  // Elige el minijuego según el tipo de tarea.
  function renderMinigame() {
    if (!activeTask) return null;

    const props = { onClose: closeTask, onComplete: completeTask };

    switch (activeTask.type) {
      case 'connect-wires':
        return <ConnectWiresGame {...props} />;
      case 'calibrate':
        return <CalibrateGame {...props} />;
      case 'sort-cargo':
        return <SortCargoGame {...props} />;
      case 'memory-sequence':
        return <MemorySequenceGame {...props} />;
      case 'scan':
        return <ScanGame {...props} />;
      case 'refuel':
        return <RefuelGame {...props} />;
      case 'align-antenna':
        return <AlignAntennaGame {...props} />;
      case 'upload-data':
        return <UploadDataGame {...props} />;
      case 'stabilize-reactor':
        return <StabilizeReactorGame {...props} />;
      case 'clean-filter':
        return <CleanFilterGame {...props} />;
      case 'power-routing':
        return <PowerRoutingGame {...props} />;
      case 'restore-navigation':
        return <RestoreNavigationGame {...props} />;
      default:
        return null;
    }
  }

  function handleCallMeeting() {
    socket.emit('callMeeting', (result) => {
      if (!result.ok) showNotice(result.message, 'error');
    });
  }

  function handleVote(target: string) {
    socket.emit('castVote', { target }, (result) => {
      if (!result.ok) showNotice(result.message, 'error');
    });
  }

  function handleKill(wristbandId: string) {
    socket.emit('eliminatePlayer', wristbandId);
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

  const completedTasks = playerTasks.filter((task) => task.completed).length;
  const canCallMeeting = !isImpostor && isAlive && !meetingUsed && !meetingActive;

  return (
    <>
      <MeetingScreen
        meeting={meeting}
        result={meetingResult}
        progress={voteProgress}
        myId={myId}
        canVote={isAlive}
        onVote={handleVote}
        onDismiss={() => setMeetingResult(null)}
      />

      {isImpostor && (
        <ImpostorDrawer
          disabled={!isAlive || meetingActive}
          onKill={handleKill}
        />
      )}

      <main className="landing">
        <section className="lobby">
          {notice && (
            <div
              role="status"
              aria-live="polite"
              style={{
                position: 'sticky',
                top: 0,
                zIndex: 10,
                padding: '10px 14px',
                borderRadius: 8,
                marginBottom: 12,
                background: notice.tone === 'error' ? '#3a1218' : '#12301f',
                color: notice.tone === 'error' ? '#ff9aa2' : '#70e1a1',
                border: `1px solid ${notice.tone === 'error' ? '#ff626b' : '#70e1a1'}`,
              }}
            >
              {notice.text}
            </div>
          )}

          <p className="landing__eyebrow">PARTIDA EN CURSO</p>

          <h1 className="lobby__title">Hola, {state.nickname ?? 'jugador'}</h1>

          {!isAlive && (
            <p className="lobby__waiting">
              Has sido eliminado. Puedes observar, pero no actuar.
            </p>
          )}

          {disconnectedNicknames.length > 0 && (
            <div className="lobby__notice">
              <strong>
                Desconectados: {disconnectedNicknames.length}/{aliveCount}
              </strong>
              <p>
                {disconnectedNicknames.join(', ')} tienen 10 minutos para volver. Si no vuelven, cuentan como eliminados.
              </p>
            </div>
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

          <section className="game-tasks">
            <div className="lobby__section-heading">
              <h2>Mis tareas</h2>
              <span>
                {completedTasks}/{playerTasks.length}
              </span>
            </div>

            <div className="game-tasks__list">
              {playerTasks.map((task) => {
                const playable = PLAYABLE_TASK_TYPES.includes(task.type);

                return (
                  <article className="game-tasks__item" key={task.id}>
                    <div>
                      <strong>{task.title}</strong>
                      <p>{task.description}</p>
                    </div>

                    {task.completed ? (
                      <span className="lobby__tag lobby__tag--registered">Completada</span>
                    ) : playable ? (
                      <button
                        type="button"
                        className="landing__button landing__button--primary"
                        disabled={!isAlive || meetingActive}
                        onClick={() => setActiveTaskId(task.id)}
                      >
                        Jugar
                      </button>
                    ) : (
                      <span className="lobby__tag lobby__tag--pending">Próximamente</span>
                    )}
                  </article>
                );
              })}
            </div>

            {renderMinigame()}
          </section>

          {!isImpostor && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 32 }}>
              <button
                type="button"
                disabled={!canCallMeeting}
                onClick={handleCallMeeting}
                aria-label={meetingUsed ? 'Reunión de emergencia usada' : 'Llamar reunión de emergencia'}
                style={{
                  width: 168,
                  height: 168,
                  padding: 24,
                  borderRadius: '50%',
                  border: `4px solid ${canCallMeeting ? '#ff626b' : '#444'}`,
                  background: canCallMeeting
                    ? 'radial-gradient(circle at 35% 30%, #ff7b82, #8a1c24)'
                    : '#2a2d33',
                  color: '#fff',
                  fontSize: 20,
                  fontWeight: 800,
                  letterSpacing: 1,
                  boxShadow: canCallMeeting ? '0 0 32px rgba(255, 98, 107, 0.6)' : 'none',
                  cursor: canCallMeeting ? 'pointer' : 'not-allowed',
                  opacity: canCallMeeting ? 1 : 0.6,
                }}
              >
                {meetingUsed ? 'Usado' : 'Emergencia'}
              </button>
            </div>
          )}

          <p className="lobby__waiting">Sala: {state.roomCode}</p>
        </section>
      </main>
    </>
  );
}

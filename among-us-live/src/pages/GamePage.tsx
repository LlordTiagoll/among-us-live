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
import CodeScanner from '../components/CodeScanner';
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
// Tiempo que se muestra "Finalizaste la tarea" antes de volver a la partida.
const FINISHED_DURATION_MS = 4000;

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

  // El progreso solo se muestra en la pantalla de reunión.
  const [globalProgress, setGlobalProgress] = useState({ completed: 0, total: 0 });
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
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

  // Tras completar una tarea, espera unos segundos y vuelve a la partida.
  useEffect(() => {
    if (!finishing) return;

    const timeout = window.setTimeout(() => {
      setActiveTaskId(null);
      setFinishing(false);
    }, FINISHED_DURATION_MS);

    return () => window.clearTimeout(timeout);
  }, [finishing]);

  // Si empieza una reunión mientras se juega, el minijuego se cierra.
  useEffect(() => {
    if (meetingActive) {
      setActiveTaskId(null);
      setFinishing(false);
      setScannerOpen(false);
    }
  }, [meetingActive]);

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

    // La tarea ya está registrada: la pantalla de "finalizada" se encarga de cerrarla.
    function handleTaskCompleted(data: { taskId: string; tasks: PlayerTask[] }) {
      setPlayerTasks(data.tasks);
    }

    function handleTaskError(message: string) {
      setNotice({ text: message, tone: 'error' });
      // Si el servidor rechaza la tarea justo al terminarla, se cierra el minijuego.
      setFinishing(false);
      setActiveTaskId(null);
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

  // Se llama con el código escaneado (NFC o QR). El servidor decide si es una tarea válida.
  function handleScannedCode(code: string) {
    setScannerOpen(false);

    socket.emit('scanTaskCode', code, (result) => {
      if (!result.ok || !result.taskId) {
        showNotice(result.message, 'error');
        return;
      }
      setActiveTaskId(result.taskId);
    });
  }

  // Lo llama el minijuego al terminar: registra la tarea y muestra la pantalla de finalizada.
  function handleMinigameComplete() {
    if (!activeTaskId || finishing) return;
    setFinishing(true);
    socket.emit('completeTask', activeTaskId);
  }

  // Cancelar cierra este intento. La tarea sigue pendiente y se puede volver a escanear.
  function closeTask() {
    setActiveTaskId(null);
    setFinishing(false);
  }

  // Elige el minijuego según el tipo de tarea.
  function renderMinigame() {
    if (!activeTask) return null;

    const props = { onClose: closeTask, onComplete: handleMinigameComplete };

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
        taskProgress={globalProgress}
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

      {scannerOpen && (
        <CodeScanner
          onCode={handleScannedCode}
          onClose={() => setScannerOpen(false)}
        />
      )}

      {activeTask && (
        <div className="minigame-overlay" role="dialog" aria-modal="true">
          <div className="minigame-overlay__inner">
            {finishing ? (
              <div className="minigame-finished">
                <p className="landing__eyebrow">TAREA</p>
                <h2>Finalizaste la tarea</h2>
                <p>Volviendo a la partida…</p>
              </div>
            ) : (
              renderMinigame()
            )}
          </div>
        </div>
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
              Has sido eliminado. Puedes seguir haciendo tus tareas, pero ya no cuentan para la tripulación.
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
                      <span className="lobby__tag lobby__tag--pending">Pendiente</span>
                    ) : (
                      <span className="lobby__tag lobby__tag--pending">Próximamente</span>
                    )}
                  </article>
                );
              })}
            </div>

            <button
              type="button"
              className="landing__button landing__button--primary"
              disabled={meetingActive || !isAlive ? false : meetingActive}
              onClick={() => setScannerOpen(true)}
              style={{ marginTop: 12 }}
            >
              Escanear código de tarea
            </button>
            <p className="lobby__waiting">
              Cada minijuego tiene una etiqueta NFC o un código QR. Escanéalo para empezar.
            </p>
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

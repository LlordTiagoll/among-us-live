import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { socket, type Room, type Role } from '../services/socket';
import type { PlayerTask } from '../services/taskTypes';
import { readNfcCode } from '../services/nfc';
import { MIN_PLAYERS, MAX_PLAYERS } from '../config/game';

type LobbyState = {
  nickname?: string;
  roomCode?: string;
  playerId?: string;
  isHost?: boolean;
  room?: Room;
};

type Notice = { text: string; tone: 'info' | 'error' };

type Reveal = { role: Role; tasks: PlayerTask[] };

const NOTICE_DURATION_MS = 3500;
const REVEAL_DURATION_MS = 3000;

// "PULSERA:07" -> "07", para mostrarlo al jugador.
function braceletNumber(code: string): string {
  return code.replace(/^PULSERA:/, '');
}

export default function LobbyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as LobbyState;

  const roomCode = state.roomCode ?? '';
  const playerId = state.playerId ?? '';

  const [room, setRoom] = useState<Room | null>(state.room ?? null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reading, setReading] = useState(false);
  // Rol recibido del servidor: se muestra 3 segundos antes de entrar a la partida.
  const [reveal, setReveal] = useState<Reveal | null>(null);

  function showNotice(text: string, tone: Notice['tone'] = 'error') {
    setNotice({ text, tone });
  }

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), NOTICE_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    function handleRoomUpdate(updatedRoom: Room) {
      if (updatedRoom.code === roomCode) {
        setRoom(updatedRoom);
      }
    }

    function handleRoleAssigned(data: Reveal) {
      setReveal(data);
    }

    socket.on('sessionUpdated', handleRoomUpdate);
    socket.on('roleAssigned', handleRoleAssigned);

    return () => {
      socket.off('sessionUpdated', handleRoomUpdate);
      socket.off('roleAssigned', handleRoleAssigned);
    };
  }, [roomCode]);

  // Tras el aviso de rol, espera 3 segundos y pasa a la partida sin mostrar el rol.
  useEffect(() => {
    if (!reveal) return;

    const timeout = window.setTimeout(() => {
      navigate('/game', {
        state: {
          nickname: state.nickname,
          roomCode,
          playerId,
          role: reveal.role,
          tasks: reveal.tasks,
        },
      });
    }, REVEAL_DURATION_MS);

    return () => window.clearTimeout(timeout);
  }, [reveal, navigate, roomCode, playerId, state.nickname]);

  const players = room?.players ?? [];
  const isHost = room?.hostId === playerId;

  function handleLeave() {
    socket.emit('leaveSession');
    navigate('/');
  }

  async function handleRegisterWristband() {
    setReading(true);
    const result = await readNfcCode();
    setReading(false);

    if (!result.ok) {
      showNotice(result.message, 'error');
      return;
    }

    socket.emit('registerWristband', { wristbandId: result.id }, (response) => {
      showNotice(response.message, response.ok ? 'info' : 'error');
    });
  }

  if (!roomCode || !playerId) {
    return (
      <main className="landing">
        <section className="lobby">
          <h1 className="lobby__title">Sala no disponible</h1>
          <p className="lobby__description">
            Vuelve al inicio para crear o buscar una partida.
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

  return (
    <main className="landing">
      {reveal && (
        <div
          role="alert"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 2000,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            padding: 24,
            background: reveal.role === 'impostor' ? '#2a0a0e' : '#0a2415',
            textAlign: 'center',
          }}
        >
          <p style={{ margin: 0, color: '#aaa', letterSpacing: 2 }}>TU ROL ES</p>
          <h1
            style={{
              margin: 0,
              fontSize: 'clamp(40px, 12vw, 72px)',
              color: reveal.role === 'impostor' ? '#ff626b' : '#70e1a1',
            }}
          >
            {reveal.role === 'impostor' ? 'IMPOSTOR' : 'TRIPULANTE'}
          </h1>
          <p style={{ margin: 0, color: '#ccc' }}>
            {reveal.role === 'impostor'
              ? 'Elimina a la tripulación sin que te descubran.'
              : 'Completa tus tareas y descubre al impostor.'}
          </p>
        </div>
      )}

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

        <button className="lobby__back" onClick={handleLeave}>
          ← Salir de la sala
        </button>

        <p className="landing__eyebrow">SALA DE ESPERA</p>
        <h1 className="lobby__title">
          {state.nickname ? `${state.nickname}, prepara tu equipo` : 'Prepara tu equipo'}
        </h1>

        <p className="lobby__description">
          Comparte el código con tus amigos para que puedan unirse.
        </p>

        <div className="lobby__code">
          <span>CÓDIGO DE PARTIDA</span>
          <strong>{roomCode}</strong>
          <button
            className="landing__button landing__button--secondary"
            onClick={() => {
              navigator.clipboard
                .writeText(roomCode)
                .then(() => showNotice('Código copiado.', 'info'))
                .catch(() => showNotice('No se pudo copiar el código.', 'error'));
            }}
          >
            Copiar código
          </button>
        </div>

        <div className="lobby__section-heading">
          <h2>Jugadores</h2>
          <span>
            {players.length}/{MAX_PLAYERS}
          </span>
        </div>

        <div className="lobby__players">
          {players.map((player) => (
            <div className="lobby__player" key={player.id}>
              <div className="lobby__avatar">
                {player.nickname.charAt(0).toUpperCase()}
              </div>

              <div className="lobby__player-info">
                <strong>
                  {player.nickname}
                  {player.id === playerId ? ' (Tú)' : ''}
                </strong>
                <span className="lobby__tag">
                  {player.isAlive ? 'Vivo' : 'Eliminado'}
                </span>
                <span>{player.isHost ? 'Anfitrión' : 'Jugador'}</span>
              </div>

              <span
                className={`lobby__tag ${
                  player.wristbandId
                    ? 'lobby__tag--registered'
                    : 'lobby__tag--pending'
                }`}
              >
                {player.wristbandId
                  ? `Pulsera ${braceletNumber(player.wristbandId)}`
                  : 'Pulsera pendiente'}
              </span>
            </div>
          ))}
        </div>

        <button
          className="landing__button landing__button--secondary"
          disabled={reading || room?.phase !== 'lobby'}
          onClick={handleRegisterWristband}
        >
          {reading ? 'Acerca tu pulsera…' : 'Registrar mi pulsera'}
        </button>

        <div className="lobby__notice">
          <strong>Antes de comenzar</strong>
          <p>
            Necesitan entre {MIN_PLAYERS} y {MAX_PLAYERS} jugadores y cada uno deberá registrar su pulsera (PULSERA:01 a PULSERA:{MAX_PLAYERS}). Sin NFC, el registro pide el código por teclado.
          </p>
        </div>

        <button
          className="landing__button landing__button--primary"
          disabled={
            !isHost ||
            room?.phase !== 'lobby' ||
            players.length < MIN_PLAYERS ||
            players.length > MAX_PLAYERS ||
            players.some((player) => !player.wristbandId)
          }
          onClick={() => {
            socket.emit('startGame', (result) => {
              if (!result.ok) showNotice(result.message, 'error');
            });
          }}
        >
          Iniciar partida
        </button>

        <p className="lobby__waiting">
          {!isHost
            ? 'Esperando a que el anfitrión inicie la partida.'
            : players.length < MIN_PLAYERS
              ? `Faltan ${MIN_PLAYERS - players.length} jugadores como mínimo.`
              : players.some((player) => !player.wristbandId)
                ? 'Todos los jugadores deben registrar su pulsera.'
                : room?.phase === 'playing'
                  ? 'La partida está en curso.'
                  : '¡Todo listo para comenzar!'}
        </p>

        {!isHost && (
          <p className="lobby__waiting">Solo el anfitrión podrá iniciar la partida.</p>
        )}
      </section>
    </main>
  );
}

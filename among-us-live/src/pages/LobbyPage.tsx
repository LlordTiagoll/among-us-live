
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { socket, type Room, type Role } from '../services/socket';

type LobbyState = {
  nickname?: string;
  roomCode?: string;
  playerId?: string;
  isHost?: boolean;
  room?: Room;
};

export default function LobbyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as LobbyState;

  const roomCode = state.roomCode ?? '';
  const playerId = state.playerId ?? '';

  const [room, setRoom] = useState<Room | null>(
    state.room ?? null,
  );

useEffect(() => {
  function handleRoomUpdate(updatedRoom: Room) {
    if (updatedRoom.code === roomCode) {
      setRoom(updatedRoom);
    }
  }

  function handleRoleAssigned(data: {
  role: Role;
  tasks: import('../services/taskTypes').PlayerTask[];
  }) {
    navigate('/game', {
      state: {
        nickname: state.nickname,
        roomCode,
        playerId,
        role: data.role,
        tasks: data.tasks,
      },
    });
  }

  socket.on('sessionUpdated', handleRoomUpdate);
  socket.on('roleAssigned', handleRoleAssigned);

  return () => {
    socket.off('sessionUpdated', handleRoomUpdate);
    socket.off('roleAssigned', handleRoleAssigned);
  };
}, [roomCode, playerId, state.nickname, navigate]);

  const players = room?.players ?? [];
  const isHost = room?.hostId === playerId;

  function handleLeave() {
    socket.emit('leaveSession');
    navigate('/');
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
      <section className="lobby">
        <button className="lobby__back" onClick={handleLeave}>
          ← Salir de la sala
        </button>

        <p className="landing__eyebrow">SALA DE ESPERA</p>
        <h1 className="lobby__title">Prepara tu equipo</h1>

        <p className="lobby__description">
          Comparte el código con tus amigos para que puedan unirse.
        </p>

        <div className="lobby__code">
          <span>CÓDIGO DE PARTIDA</span>
          <strong>{roomCode}</strong>
          <button
            className="landing__button landing__button--secondary"
            onClick={() => {
              navigator.clipboard.writeText(roomCode).catch(() => {
                window.alert('No se pudo copiar el código.');
              });
            }}
          >
            Copiar código
          </button>
        </div>

        <div className="lobby__section-heading">
          <h2>Jugadores</h2>
          <span>{players.length}/10</span>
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
                <span>{player.nickname}</span>

                <span className="lobby__tag">
                  {player.isAlive ? 'Vivo' : 'Eliminado'}
                </span>
                <span>
                  {player.isHost ? 'Anfitrión' : 'Jugador'}
                </span>
              </div>

              <span
                className={`lobby__tag ${
                  player.wristbandId
                    ? 'lobby__tag--registered'
                    : 'lobby__tag--pending'
                }`}
              >
                {player.wristbandId ? 'NFC registrado' : 'NFC pendiente'}
              </span>
            </div>
          ))}
        </div>
        <button
          className="landing__button landing__button--secondary"
          onClick={() => {
            const wristbandId = window.prompt(
              'Introduce el identificador de prueba de tu pulsera NFC:',
            );

            if (!wristbandId?.trim()) {
              return;
            }

            socket.emit(
              'registerWristband',
              { wristbandId },
              (result) => {
                window.alert(result.message);
              },
            );
          }}
        >
          Simular lectura NFC
        </button>
        <div className="lobby__notice">
          <strong>Antes de comenzar</strong>
          <p>
            Necesitan entre 4 y 10 jugadores y cada uno deberá
            registrar su propia pulsera NFC. El registro todavía
            no está implementado.
          </p>
        </div>

        <button
          className="landing__button landing__button--primary"
          disabled={
            !isHost ||
            room?.phase !== 'lobby' ||
            players.length < 4 ||
            players.length > 10 ||
            players.some((player) => !player.wristbandId)
          }
          onClick={() => {
            socket.emit('startGame', (result) => {
              if (!result.ok) {
                window.alert(result.message);
              }
            });
          }}
        >
          Iniciar partida
        </button>

        <p className="lobby__waiting">
          {!isHost
            ? 'Esperando a que el anfitrión inicie la partida.'
            : players.length < 4
              ? `Faltan ${4 - players.length} jugadores como mínimo.`
              : players.some((player) => !player.wristbandId)
                ? 'Todos los jugadores deben registrar su pulsera.'
                : room?.phase === 'playing'
                  ? 'La partida está en curso.'
                  : '¡Todo listo para comenzar!'}
        </p>

        {!isHost && (
          <p className="lobby__waiting">
            Solo el anfitrión podrá iniciar la partida.
          </p>
        )}
      </section>
    </main>
  );
}

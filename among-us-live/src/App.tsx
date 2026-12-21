import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import LandingPage from './pages/LandingPage';
import LobbyPage from './pages/LobbyPage';
import GamePage from './pages/GamePage';
import ResultsPage from './pages/ResultsPage';
import { socket } from './services/socket';

const SESSION_KEY = 'amongus.session';

type StoredSession = {
  token: string;
  roomCode: string;
  nickname: string;
};

function saveSession(session: StoredSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

function readSession(): StoredSession | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as StoredSession;
  } catch {
    clearSession();
    return null;
  }
}

function App() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    // Al cargar la página o reconectarse, intenta volver a la sala guardada.
    function tryRejoin() {
      const stored = readSession();
      if (!stored) return;

      socket.emit('rejoinSession', { token: stored.token }, (result) => {
        if (!result.ok) {
          clearSession();
          return;
        }

        const nickname =
          result.room.players.find((player) => player.id === result.playerId)?.nickname ??
          stored.nickname;

        if (result.room.phase === 'playing' && result.role) {
          navigate('/game', {
            state: {
              nickname,
              roomCode: result.room.code,
              playerId: result.playerId,
              role: result.role,
              tasks: result.tasks,
            },
          });
          return;
        }

        if (result.room.phase === 'finished') {
          navigate('/results', {
            state: {
              winner: result.room.lastResult?.winner,
              reason: result.room.lastResult?.reason,
              roomCode: result.room.code,
            },
          });
          return;
        }

        navigate('/lobby', {
          state: {
            nickname,
            roomCode: result.room.code,
            playerId: result.playerId,
            isHost: result.isHost,
            room: result.room,
          },
        });
      });
    }

    if (socket.connected) tryRejoin();
    socket.on('connect', tryRejoin);

    return () => {
      socket.off('connect', tryRejoin);
    };
  }, [navigate]);

  function handleCreateGame(nickname: string, meetingMinutes: number) {
    setServerError('');

    socket.emit(
      'createSession',
      { nickname, meetingDurationSeconds: meetingMinutes * 60 },
      (result) => {
        if (!result.ok) {
          setServerError(result.message);
          return;
        }

        saveSession({ token: result.token, roomCode: result.room.code, nickname });

        navigate('/lobby', {
          state: {
            nickname,
            roomCode: result.room.code,
            playerId: result.playerId,
            isHost: result.isHost,
            room: result.room,
          },
        });
      },
    );
  }

  function handleJoinGame(nickname: string, roomCode: string) {
    setServerError('');

    socket.emit(
      'joinSession',
      { nickname, code: roomCode },
      (result) => {
        if (!result.ok) {
          setServerError(result.message);
          return;
        }

        saveSession({ token: result.token, roomCode: result.room.code, nickname });

        navigate('/lobby', {
          state: {
            nickname,
            roomCode: result.room.code,
            playerId: result.playerId,
            isHost: result.isHost,
            room: result.room,
          },
        });
      },
    );
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <LandingPage
            onCreateGame={handleCreateGame}
            onJoinGame={handleJoinGame}
            serverError={serverError}
          />
        }
      />

      <Route path="/lobby" element={<LobbyPage />} />
      <Route path="/game" element={<GamePage />} />
      <Route path="/results" element={<ResultsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;

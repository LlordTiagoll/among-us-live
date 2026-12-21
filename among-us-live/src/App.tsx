import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import LobbyPage from './pages/LobbyPage';
import GamePage from './pages/GamePage';
import ResultsPage from './pages/ResultsPage';
import { socket } from './services/socket';

function App() {
  const navigate = useNavigate();

  function handleCreateGame(nickname: string, meetingMinutes: number) {
    socket.emit(
      'createSession',
      { nickname, meetingDurationSeconds: meetingMinutes * 60 },
      (result) => {
        if (!result.ok) {
          window.alert(result.message);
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
      },
    );
  }

  function handleJoinGame(nickname: string, roomCode: string) {
    socket.emit(
      'joinSession',
      { nickname, code: roomCode },
      (result) => {
        if (!result.ok) {
          window.alert(result.message);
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

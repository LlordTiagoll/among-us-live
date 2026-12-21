import { useState } from 'react';

const MIN_MEETING_MINUTES = 1;
const MAX_MEETING_MINUTES = 10;
const DEFAULT_MEETING_MINUTES = 5;

type LandingPageProps = {
  onCreateGame: (nickname: string, meetingMinutes: number) => void;
  onJoinGame: (nickname: string, roomCode: string) => void;
  // Errores que devuelve el servidor (sala llena, código inexistente, etc.).
  serverError?: string;
};

export default function LandingPage({
  onCreateGame,
  onJoinGame,
  serverError = '',
}: LandingPageProps) {
  const [nickname, setNickname] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [meetingMinutes, setMeetingMinutes] = useState(DEFAULT_MEETING_MINUTES);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  function handleCreateGame() {
    const name = nickname.trim();

    if (!name) {
      setError('Escribe tu apodo para continuar.');
      return;
    }

    setError('');
    onCreateGame(name, meetingMinutes);
  }

  function handleJoinGame() {
    const name = nickname.trim();
    const code = roomCode.trim().toUpperCase();

    if (!name) {
      setError('Escribe tu apodo para continuar.');
      return;
    }

    if (!code) {
      setError('Introduce el código de la partida.');
      return;
    }

    setError('');
    onJoinGame(name, code);
  }

  const message = error || serverError;

  return (
    <main className="landing">
      <section className="landing__panel">
        <p className="landing__eyebrow">UNA PARTIDA. UN IMPOSTOR.</p>

        <h1 className="landing__title">
          AMONG US
          <span>LIVE</span>
        </h1>

        <p className="landing__description">
          Explora, completa misiones y descubre quién está saboteando la partida.
        </p>

        <label className="landing__label" htmlFor="nickname">
          Tu apodo
        </label>

        <input
          id="nickname"
          className="landing__input"
          type="text"
          placeholder="Ej. Astronauta01"
          maxLength={20}
          value={nickname}
          onChange={(event) => {
            setNickname(event.target.value);
            setError('');
          }}
        />

        {!joining && (
          <>
            <label className="landing__label" htmlFor="meeting-minutes">
              Duración de las reuniones (minutos)
            </label>

            <input
              id="meeting-minutes"
              className="landing__input"
              type="number"
              min={MIN_MEETING_MINUTES}
              max={MAX_MEETING_MINUTES}
              step={1}
              value={meetingMinutes}
              onChange={(event) => {
                const parsed = Math.round(Number(event.target.value));
                if (Number.isNaN(parsed)) return;
                setMeetingMinutes(
                  Math.min(MAX_MEETING_MINUTES, Math.max(MIN_MEETING_MINUTES, parsed)),
                );
              }}
            />
          </>
        )}

        {joining && (
          <>
            <label className="landing__label" htmlFor="room-code">
              Código de partida
            </label>

            <input
              id="room-code"
              className="landing__input"
              type="text"
              placeholder="Ej. A7K9P2"
              maxLength={6}
              value={roomCode}
              onChange={(event) => {
                setRoomCode(event.target.value);
                setError('');
              }}
            />
          </>
        )}

        {message && (
          <p className="landing__error" role="alert">
            {message}
          </p>
        )}

        <div className="landing__actions">
          {!joining ? (
            <>
              <button
                className="landing__button landing__button--primary"
                onClick={handleCreateGame}
              >
                Crear partida
              </button>

              <button
                className="landing__button landing__button--secondary"
                onClick={() => {
                  setJoining(true);
                  setError('');
                }}
              >
                Unirse a una partida
              </button>
            </>
          ) : (
            <>
              <button
                className="landing__button landing__button--primary"
                onClick={handleJoinGame}
              >
                Entrar a la sala
              </button>

              <button
                className="landing__button landing__button--secondary"
                onClick={() => {
                  setJoining(false);
                  setRoomCode('');
                  setError('');
                }}
              >
                Volver
              </button>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

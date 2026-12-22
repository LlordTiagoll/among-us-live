import { useEffect, useState } from 'react';
import type { MeetingEnded, MeetingStarted } from '../services/socket';

type MeetingScreenProps = {
  meeting: MeetingStarted | null;
  result: MeetingEnded | null;
  progress: { voted: number; total: number };
  taskProgress: { completed: number; total: number };
  myId: string;
  canVote: boolean;
  onVote: (target: string) => void;
  onDismiss: () => void;
};

const STYLES = `
.meeting-overlay { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; background: #1c1f24; overflow: hidden; }
.meeting-door { position: absolute; inset: 0; background: repeating-linear-gradient(to bottom, #5b6068 0px, #5b6068 18px, #3d4147 18px, #3d4147 22px); animation: meeting-door-down 1.2s ease-out both; pointer-events: none; }
@keyframes meeting-door-down { from { transform: translateY(-100%); } to { transform: translateY(0); } }
.meeting-card { position: relative; z-index: 1; width: min(480px, 92vw); max-height: 90vh; overflow-y: auto; background: #0f1115; border: 2px solid #70e1a1; border-radius: 12px; padding: 24px; color: #f5f5f5; text-align: center; }
.meeting-card h2 { margin: 0 0 8px; }
.meeting-card__timer { font-size: 2.2rem; font-weight: 700; margin: 12px 0; color: #ffd166; }
.meeting-card__options { display: flex; flex-direction: column; gap: 8px; margin-top: 16px; }
.meeting-card__options button { padding: 10px; border-radius: 8px; border: 1px solid #70e1a1; background: transparent; color: inherit; cursor: pointer; }
.meeting-card__tasks { margin: 20px 0 4px; }
.meeting-card__tasks-track { height: 12px; border-radius: 999px; background: rgba(255,255,255,0.1); overflow: hidden; }
.meeting-card__tasks-fill { height: 100%; background: #70e1a1; transition: width 300ms ease; }
`;

export default function MeetingScreen({
  meeting,
  result,
  progress,
  taskProgress,
  myId,
  canVote,
  onVote,
  onDismiss,
}: MeetingScreenProps) {
  const [now, setNow] = useState(Date.now());
  const [hasVoted, setHasVoted] = useState(false);

  useEffect(() => {
    if (!meeting) return;
    setHasVoted(false);
    const interval = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(interval);
  }, [meeting]);

  if (!meeting && !result) return null;

  const secondsLeft = meeting
    ? Math.max(0, Math.ceil((meeting.endsAt - now) / 1000))
    : 0;

  const taskPercent =
    taskProgress.total > 0
      ? Math.min(100, (taskProgress.completed / taskProgress.total) * 100)
      : 0;

  function handleVote(target: string) {
    setHasVoted(true);
    onVote(target);
  }

  return (
    <div className="meeting-overlay" role="dialog" aria-modal="true">
      <style>{STYLES}</style>

      {meeting && <div className="meeting-door" />}

      <div className="meeting-card">
        {result ? (
          <>
            <h2>Resultado de la votación</h2>
            {result.ejectedNickname ? (
              <p>
                <strong>{result.ejectedNickname}</strong> ha sido expulsado.
              </p>
            ) : (
              <p>
                {result.tie
                  ? 'Hubo empate. Nadie ha sido expulsado.'
                  : 'Nadie ha sido expulsado.'}
              </p>
            )}
            <p>Votos en blanco: {result.blankVotes}</p>
            <button
              type="button"
              className="landing__button landing__button--primary"
              onClick={onDismiss}
            >
              Continuar
            </button>
          </>
        ) : meeting ? (
          <>
            <h2>Reunión de emergencia</h2>
            <p>Convocada por {meeting.callerNickname}</p>
            <div className="meeting-card__timer">{secondsLeft}s</div>
            <p>
              Votos: {progress.voted}/{progress.total}
            </p>

            <div className="meeting-card__tasks">
              <p>
                Progreso de la tripulación: {taskProgress.completed}/{taskProgress.total}
              </p>
              <div
                className="meeting-card__tasks-track"
                role="progressbar"
                aria-label="Progreso de tareas de la tripulación"
                aria-valuemin={0}
                aria-valuemax={taskProgress.total}
                aria-valuenow={taskProgress.completed}
              >
                <div className="meeting-card__tasks-fill" style={{ width: `${taskPercent}%` }} />
              </div>
            </div>

            {canVote ? (
              hasVoted ? (
                <p>Tu voto ha sido registrado. Esperando al resto…</p>
              ) : (
                <div className="meeting-card__options">
                  {meeting.candidates
                    .filter((candidate) => candidate.id !== myId)
                    .map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        onClick={() => handleVote(candidate.id)}
                      >
                        {candidate.nickname}
                      </button>
                    ))}
                  <button type="button" onClick={() => handleVote('blank')}>
                    En blanco
                  </button>
                </div>
              )
            ) : (
              <p>Estás eliminado: solo puedes observar la votación.</p>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

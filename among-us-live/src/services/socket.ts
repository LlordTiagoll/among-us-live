import { io, type Socket } from 'socket.io-client';
import type { PlayerTask } from './taskTypes';

export type Player = {
  id: string;
  nickname: string;
  isHost: boolean;
  wristbandId?: string;
  isAlive: boolean;
  connected: boolean;
};

export type GamePhase = 'lobby' | 'playing' | 'finished';
export type Role = 'impostor' | 'crewmate';

export type Room = {
  code: string;
  hostId: string;
  players: Player[];
  phase: GamePhase;
  meetingDurationSeconds: number;
  usedMeetingIds: string[];
  meetingActive: boolean;
  lastResult: { winner: 'crewmates' | 'impostor'; reason: 'tasks' | 'elimination' } | null;
};

export type SessionResult =
  | { ok: true; room: Room; playerId: string; isHost: boolean; token: string }
  | { ok: false; message: string };

export type RejoinResult =
  | {
      ok: true;
      room: Room;
      playerId: string;
      isHost: boolean;
      role: Role | null;
      tasks: PlayerTask[];
    }
  | { ok: false; message: string };

export type MeetingStarted = {
  callerId: string;
  callerNickname: string;
  endsAt: number;
  durationSeconds: number;
  candidates: { id: string; nickname: string }[];
};

export type MeetingEnded = {
  ejectedId: string | null;
  ejectedNickname: string | null;
  tie: boolean;
  blankVotes: number;
  votes: Record<string, number>;
};

type Ack = (result: { ok: boolean; message: string }) => void;

export type ClientToServerEvents = {
  eliminatePlayer: (wristbandId: string) => void;
  completeTask: (taskId: string) => void;
  scanTaskCode: (
    code: string,
    callback: (result: { ok: boolean; message: string; taskId?: string }) => void,
  ) => void;
  startGame: (callback: Ack) => void;
  restartGame: (callback: Ack) => void;
  registerWristband: (payload: { wristbandId: string }, callback: Ack) => void;
  createSession: (
    payload: { nickname: string; meetingDurationSeconds?: number },
    callback: (result: SessionResult) => void,
  ) => void;
  joinSession: (
    payload: { nickname: string; code: string },
    callback: (result: SessionResult) => void,
  ) => void;
  rejoinSession: (
    payload: { token: string },
    callback: (result: RejoinResult) => void,
  ) => void;
  leaveSession: () => void;
  callMeeting: (callback: Ack) => void;
  castVote: (payload: { target: string }, callback: Ack) => void;
};

export type ServerToClientEvents = {
  playerEliminated: (data: { playerId: string; nickname: string }) => void;
  taskProgressUpdated: (data: { completed: number; total: number }) => void;
  gameEnded: (data: {
    winner: 'crewmates' | 'impostor';
    reason: 'tasks' | 'elimination';
  }) => void;
  gameRestarted: () => void;
  taskCompleted: (data: { taskId: string; tasks: PlayerTask[] }) => void;
  taskError: (message: string) => void;
  roleAssigned: (data: { role: Role; tasks: PlayerTask[] }) => void;
  sessionUpdated: (room: Room) => void;
  meetingStarted: (data: MeetingStarted) => void;
  meetingVoteProgress: (data: { voted: number; total: number }) => void;
  meetingEnded: (data: MeetingEnded) => void;
};

// Dirección del servidor: en producción se define con VITE_SERVER_URL al construir el cliente.
// En desarrollo, si no existe la variable, se usa el servidor local.
const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3000';

// El tipo del socket lleva los eventos; io() no admite argumentos de tipo.
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(SERVER_URL, {
  autoConnect: true,
});

export type GameSocket = typeof socket;

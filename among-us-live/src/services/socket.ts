import { io } from 'socket.io-client';
import type { PlayerTask } from './taskTypes';

export type Player = {
  id: string;
  nickname: string;
  isHost: boolean;
  wristbandId?: string;
  isAlive: boolean;
};

export type Room = {
  code: string;
  hostId: string;
  players: Player[];
  phase: GamePhase;
};

export type SessionResult =
  | {
      ok: true;
      room: Room;
      playerId: string;
      isHost: boolean;
    }
  | {
      ok: false;
      message: string;
    };

type ClientToServerEvents = {
  eliminatePlayer: (wristbandId: string) => void;
  completeTask: (taskId: string) => void;
  startGame: (
    callback: (result: { ok: boolean; message: string }) => void,
  ) => void;
  registerWristband: (
    payload: { wristbandId: string },
    callback: (result: { ok: boolean; message: string }) => void,
  ) => void;

  createSession: (
    payload: { nickname: string },
    callback: (result: SessionResult) => void,
  ) => void;

  joinSession: (
    payload: { nickname: string; code: string },
    callback: (result: SessionResult) => void,
  ) => void;

  leaveSession: () => void;
};

type ServerToClientEvents = {
  playerEliminated: (data: {
    playerId: string;
    nickname: string;
  }) => void;
  taskProgressUpdated: (data: {
      completed: number;
      total: number;
    }) => void;

  gameEnded: (data: {
      winner: 'crewmates' | 'impostor';
      reason: 'tasks' | 'elimination';
    }) => void;
  taskCompleted: (data: {
      taskId: string;
      tasks: PlayerTask[];
    }) => void;

  taskError: (message: string) => void;
  sessionUpdated: (room: Room) => void;

  roleAssigned: (data: {
    role: Role;
    tasks: PlayerTask[];
  }) => void;
};

export const socket = io<ServerToClientEvents, ClientToServerEvents>(
  'http://localhost:3000',
  {
    autoConnect: true,
  },
);

export type GameSocket = typeof socket;

export type GamePhase = 'lobby' | 'playing';

export type Role = 'impostor' | 'crewmate';

import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { Server, type Socket } from 'socket.io';
import {
  assignRandomTasks,
  PLAYABLE_TASK_TYPES,
  type PlayerTask,
} from './game/tasks.js';

type Player = {
  id: string;
  nickname: string;
  isHost: boolean;
  wristbandId?: string;
  isAlive: boolean;
  connected: boolean;
};

type GamePhase = 'lobby' | 'playing' | 'finished';
type Role = 'impostor' | 'crewmate';
type Winner = 'crewmates' | 'impostor';
type EndReason = 'tasks' | 'elimination';

type Room = {
  code: string;
  hostId: string;
  players: Player[];
  phase: GamePhase;
  meetingDurationSeconds: number;
  usedMeetingIds: string[];
  meetingActive: boolean;
  lastResult: { winner: Winner; reason: EndReason } | null;
};

type Meeting = {
  callerId: string;
  endsAt: number;
  votes: Map<string, string>; // voterId -> targetId | 'blank'
  timer: ReturnType<typeof setTimeout>;
};

// Relaciona el token de sesión del navegador con el jugador. Nunca se envía a otros jugadores.
type Session = { roomCode: string; playerId: string };

type Ack = (result: { ok: boolean; message: string }) => void;

type SessionResult =
  | { ok: true; room: Room; playerId: string; isHost: boolean; token: string }
  | { ok: false; message: string };

type RejoinResult =
  | {
      ok: true;
      room: Room;
      playerId: string;
      isHost: boolean;
      role: Role | null;
      tasks: PlayerTask[];
    }
  | { ok: false; message: string };

type ClientToServerEvents = {
  eliminatePlayer: (braceletCode: string) => void;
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

type ServerToClientEvents = {
  playerEliminated: (data: { playerId: string; nickname: string }) => void;
  taskProgressUpdated: (data: { completed: number; total: number }) => void;
  gameEnded: (data: { winner: Winner; reason: EndReason }) => void;
  gameRestarted: () => void;
  taskCompleted: (data: { taskId: string; tasks: PlayerTask[] }) => void;
  taskError: (message: string) => void;
  roleAssigned: (data: { role: Role; tasks: PlayerTask[] }) => void;
  sessionUpdated: (room: Room) => void;
  meetingStarted: (data: {
    callerId: string;
    callerNickname: string;
    endsAt: number;
    durationSeconds: number;
    candidates: { id: string; nickname: string }[];
  }) => void;
  meetingVoteProgress: (data: { voted: number; total: number }) => void;
  meetingEnded: (data: {
    ejectedId: string | null;
    ejectedNickname: string | null;
    tie: boolean;
    blankVotes: number;
    votes: Record<string, number>;
  }) => void;
};

type SocketData = { roomCode?: string; token?: string };

type GameSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

const app = express();
const httpServer = createServer(app);
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>(httpServer, { cors: { origin: true } });

const rooms = new Map<string, Room>();
const rolesByPlayer = new Map<string, Role>();
const tasksByPlayer = new Map<string, PlayerTask[]>();
const meetingsByRoom = new Map<string, Meeting>();
const sessionsByToken = new Map<string, Session>();
const disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

const CODE_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// Jugadores para empezar y máximo por sala. Mantén estos valores iguales en el cliente
// (among-us-live/src/config/game.ts). Cada jugador tiene una pulsera numerada del 01 al MAX_PLAYERS.
const MIN_PLAYERS = 3;
const MAX_PLAYERS = 18;
// Duración de las reuniones: 5 min por defecto, configurable entre 1 y 10 min.
const DEFAULT_MEETING_SECONDS = 300;
const MIN_MEETING_SECONDS = 60;
const MAX_MEETING_SECONDS = 600;
// Tiempo para reconectarse durante una partida antes de contar al jugador como eliminado.
const RECONNECT_GRACE_MS = 10 * 60 * 1000;
// Prefijo de los códigos de las etiquetas NFC y de los QR de cada minijuego.
// Ejemplo: "TASK:calibrate". Las etiquetas y los QR deben contener este texto exacto.
const TASK_CODE_PREFIX = 'TASK:';
// Prefijo de las pulseras de los jugadores. Ejemplo: "PULSERA:07".
const BRACELET_PREFIX = 'PULSERA:';

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'among-us-live-server',
    activeRooms: rooms.size,
  });
});

function generateRoomCode(): string {
  let code = '';
  do {
    code = Array.from(
      { length: 6 },
      () => CODE_CHARACTERS[Math.floor(Math.random() * CODE_CHARACTERS.length)],
    ).join('');
  } while (rooms.has(code));
  return code;
}

function normalizeNickname(nickname: string): string {
  return nickname.trim().slice(0, 20);
}

function getNicknameError(nickname: string): string | null {
  if (!nickname) return 'El apodo es obligatorio.';
  if (nickname.length < 2) return 'El apodo debe tener al menos 2 caracteres.';
  return null;
}

function clampMeetingDuration(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_MEETING_SECONDS;
  }
  return Math.min(MAX_MEETING_SECONDS, Math.max(MIN_MEETING_SECONDS, Math.round(value)));
}

// Convierte lo que se lee de una pulsera en su código canónico, por ejemplo "PULSERA:07".
// Acepta "PULSERA:7", "pulsera:07" o simplemente "7". Devuelve null si no es una pulsera válida.
function normalizeBraceletCode(raw: string): string | null {
  const text = raw.trim().toUpperCase();
  const digits = text.startsWith(BRACELET_PREFIX) ? text.slice(BRACELET_PREFIX.length) : text;

  if (!/^\d{1,2}$/.test(digits)) return null;

  const number = Number(digits);
  if (number < 1 || number > MAX_PLAYERS) return null;

  return `${BRACELET_PREFIX}${String(number).padStart(2, '0')}`;
}

// Envía la sala y, durante la partida, el progreso de tareas.
function broadcastRoom(room: Room): void {
  io.to(room.code).emit('sessionUpdated', room);
  if (room.phase === 'playing') {
    io.to(room.code).emit('taskProgressUpdated', getTaskProgress(room));
  }
}

function findRoomOfPlayer(socketId: string): Room | undefined {
  return [...rooms.values()].find((room) =>
    room.players.some((player) => player.id === socketId),
  );
}

// Jugadores vivos (aunque estén desconectados): se usan para la victoria por eliminación.
function getAlivePlayers(room: Room): Player[] {
  return room.players.filter((player) => player.isAlive);
}

// Jugadores vivos y conectados: son los que pueden votar y ser candidatos.
function getConnectedAlive(room: Room): Player[] {
  return room.players.filter((player) => player.isAlive && player.connected);
}

// Progreso de tareas.
// - Meta (total): número de tripulantes activos (vivos y conectados).
// - Completadas: tareas hechas por tripulantes que siguen vivos. Las de los eliminados
//   se pueden hacer, pero no cuentan.
function getTaskProgress(room: Room): { completed: number; total: number } {
  const crewmates = room.players.filter(
    (player) => rolesByPlayer.get(player.id) === 'crewmate',
  );

  const completed = crewmates
    .filter((player) => player.isAlive)
    .reduce(
      (total, player) =>
        total + (tasksByPlayer.get(player.id) ?? []).filter((item) => item.completed).length,
      0,
    );

  const total = crewmates.filter((player) => player.isAlive && player.connected).length;

  return { completed, total };
}

// Los tripulantes ganan por tareas cuando completan la meta actual.
function checkTaskVictory(room: Room): void {
  if (room.phase !== 'playing') return;

  const { completed, total } = getTaskProgress(room);
  if (total > 0 && completed >= total) {
    endGame(room, 'crewmates', 'tasks');
  }
}

// Cuenta los votos válidos: solo los de jugadores vivos y conectados.
function countVotes(room: Room, meeting: Meeting): number {
  let count = 0;
  for (const voterId of meeting.votes.keys()) {
    const voter = room.players.find((player) => player.id === voterId);
    if (voter && voter.isAlive && voter.connected) count++;
  }
  return count;
}

// Única fuente de verdad para las condiciones de victoria por eliminación.
function getEliminationWinner(room: Room): Winner | null {
  const alive = getAlivePlayers(room);
  const aliveImpostors = alive.filter(
    (player) => rolesByPlayer.get(player.id) === 'impostor',
  ).length;
  const aliveCrewmates = alive.length - aliveImpostors;

  if (aliveImpostors === 0) return 'crewmates';
  if (aliveImpostors >= aliveCrewmates) return 'impostor';
  return null;
}

function endGame(room: Room, winner: Winner, reason: EndReason): void {
  clearMeeting(room.code);
  room.phase = 'finished';
  room.lastResult = { winner, reason };
  broadcastRoom(room);
  io.to(room.code).emit('gameEnded', { winner, reason });
}

function clearMeeting(roomCode: string): void {
  const meeting = meetingsByRoom.get(roomCode);
  if (meeting) clearTimeout(meeting.timer);
  meetingsByRoom.delete(roomCode);
  const room = rooms.get(roomCode);
  if (room) room.meetingActive = false;
}

function startMeeting(room: Room, callerId: string, callerNickname: string): void {
  const durationMs = room.meetingDurationSeconds * 1000;
  const endsAt = Date.now() + durationMs;

  const timer = setTimeout(() => resolveMeeting(room.code), durationMs);

  meetingsByRoom.set(room.code, {
    callerId,
    endsAt,
    votes: new Map(),
    timer,
  });

  room.meetingActive = true;

  io.to(room.code).emit('meetingStarted', {
    callerId,
    callerNickname,
    endsAt,
    durationSeconds: room.meetingDurationSeconds,
    candidates: getConnectedAlive(room).map((player) => ({
      id: player.id,
      nickname: player.nickname,
    })),
  });

  broadcastRoom(room);
}

// Si todos los jugadores vivos y conectados ya han votado, cierra la reunión.
function checkMeetingReady(room: Room): void {
  const meeting = meetingsByRoom.get(room.code);
  if (!meeting) return;
  if (countVotes(room, meeting) >= getConnectedAlive(room).length) {
    resolveMeeting(room.code);
  }
}

function resolveMeeting(roomCode: string): void {
  const meeting = meetingsByRoom.get(roomCode);
  const room = rooms.get(roomCode);
  if (!meeting || !room) return;

  clearTimeout(meeting.timer);
  meetingsByRoom.delete(roomCode);
  room.meetingActive = false;

  const counts = new Map<string, number>();
  let blankVotes = 0;

  for (const [voterId, target] of meeting.votes) {
    const voter = room.players.find((player) => player.id === voterId);
    // Los votos de jugadores desconectados o eliminados no cuentan.
    if (!voter || !voter.isAlive || !voter.connected) continue;

    if (target === 'blank') {
      blankVotes++;
    } else {
      counts.set(target, (counts.get(target) ?? 0) + 1);
    }
  }

  const ranking: [string, number][] = [
    ['blank', blankVotes],
    ...counts.entries(),
  ].sort((a, b) => b[1] - a[1]);

  const [topOption, topCount] = ranking[0];
  const second = ranking[1];
  const tie = second !== undefined && second[1] === topCount && topCount > 0;

  const ejected =
    topOption !== 'blank' && topCount > 0 && !tie
      ? room.players.find((player) => player.id === topOption)
      : undefined;

  if (ejected) {
    ejected.isAlive = false;
  }

  io.to(roomCode).emit('meetingEnded', {
    ejectedId: ejected?.id ?? null,
    ejectedNickname: ejected?.nickname ?? null,
    tie: tie && topCount > 0,
    blankVotes,
    votes: Object.fromEntries(counts),
  });

  broadcastRoom(room);

  if (room.phase === 'playing') {
    const winner = getEliminationWinner(room);
    if (winner) {
      endGame(room, winner, 'elimination');
    } else {
      checkTaskVictory(room);
    }
  }
}

function cancelDisconnectTimer(token: string): void {
  const timer = disconnectTimers.get(token);
  if (timer) clearTimeout(timer);
  disconnectTimers.delete(token);
}

// Marca a un jugador como eliminado y comprueba el estado de la partida.
function markPlayerGone(room: Room, playerId: string): void {
  const player = room.players.find((item) => item.id === playerId);
  if (!player) return;

  player.isAlive = false;
  player.connected = false;
  broadcastRoom(room);
  checkMeetingReady(room);

  if (room.phase === 'playing') {
    const winner = getEliminationWinner(room);
    if (winner) {
      endGame(room, winner, 'elimination');
      return;
    }
    checkTaskVictory(room);
    if (room.phase !== 'playing') return;
  }

  // Si ya no queda nadie conectado ni pendiente de volver, se cierra la sala.
  if (room.players.every((item) => !item.connected && !item.isAlive)) {
    clearMeeting(room.code);
    rooms.delete(room.code);
    console.log(`Sala eliminada: ${room.code}`);
  }
}

function expireSession(token: string): void {
  disconnectTimers.delete(token);
  const session = sessionsByToken.get(token);
  sessionsByToken.delete(token);
  if (!session) return;

  const room = rooms.get(session.roomCode);
  if (!room) return;

  markPlayerGone(room, session.playerId);
}

// Salida en la lobby: el jugador se quita de la sala.
function removePlayer(socketId: string, roomCode: string): void {
  const room = rooms.get(roomCode);
  if (!room) return;

  room.players = room.players.filter((player) => player.id !== socketId);
  room.usedMeetingIds = room.usedMeetingIds.filter((id) => id !== socketId);

  if (room.players.length === 0) {
    rooms.delete(roomCode);
    console.log(`Sala eliminada: ${roomCode}`);
    return;
  }

  if (!room.players.some((player) => player.id === room.hostId)) {
    room.hostId = room.players[0].id;
  }
  for (const player of room.players) {
    player.isHost = player.id === room.hostId;
  }

  broadcastRoom(room);
}

// Cambia el identificador de socket de un jugador al reconectarse, conservando su estado.
function transferPlayerIdentity(room: Room, oldId: string, newId: string): void {
  const player = room.players.find((item) => item.id === oldId);
  if (!player) return;

  player.id = newId;

  if (room.hostId === oldId) room.hostId = newId;
  for (const item of room.players) {
    item.isHost = item.id === room.hostId;
  }

  room.usedMeetingIds = room.usedMeetingIds.map((id) => (id === oldId ? newId : id));

  const role = rolesByPlayer.get(oldId);
  if (role) {
    rolesByPlayer.delete(oldId);
    rolesByPlayer.set(newId, role);
  }

  const tasks = tasksByPlayer.get(oldId);
  if (tasks) {
    tasksByPlayer.delete(oldId);
    tasksByPlayer.set(newId, tasks);
  }

  const meeting = meetingsByRoom.get(room.code);
  if (meeting) {
    if (meeting.callerId === oldId) meeting.callerId = newId;
    const renamed = new Map<string, string>();
    for (const [voterId, target] of meeting.votes) {
      renamed.set(
        voterId === oldId ? newId : voterId,
        target === oldId ? newId : target,
      );
    }
    meeting.votes = renamed;
  }
}

function registerPlayer(
  socket: GameSocket,
  room: Room,
  nickname: string,
  isHost: boolean,
  callback: (result: SessionResult) => void,
): void {
  room.players.push({
    id: socket.id,
    nickname,
    isHost,
    isAlive: true,
    connected: true,
  });

  const token = randomUUID();
  sessionsByToken.set(token, { roomCode: room.code, playerId: socket.id });

  socket.join(room.code);
  socket.data.roomCode = room.code;
  socket.data.token = token;

  broadcastRoom(room);
  callback({ ok: true, room, playerId: socket.id, isHost, token });
}

function handleDisconnect(socket: GameSocket): void {
  const { roomCode, token } = socket.data;
  if (!roomCode) return;

  const room = rooms.get(roomCode);
  if (!room) return;

  if (room.phase === 'lobby') {
    if (token) sessionsByToken.delete(token);
    removePlayer(socket.id, roomCode);
    return;
  }

  const player = room.players.find((item) => item.id === socket.id);
  if (!player) return;

  player.connected = false;
  broadcastRoom(room);
  checkMeetingReady(room);
  // Un tripulante desconectado deja de contar para la meta de tareas.
  checkTaskVictory(room);

  if (token) {
    cancelDisconnectTimer(token);
    disconnectTimers.set(
      token,
      setTimeout(() => expireSession(token), RECONNECT_GRACE_MS),
    );
  }
}

io.on('connection', (socket) => {
  console.log(`Cliente conectado: ${socket.id}`);

  // Registra la pulsera de un jugador en la sala. La pulsera lleva el texto PULSERA:NN.
  socket.on('registerWristband', ({ wristbandId }, callback) => {
    const roomCode = socket.data.roomCode;
    if (!roomCode) {
      callback({ ok: false, message: 'No estás dentro de una sala.' });
      return;
    }
    if (typeof wristbandId !== 'string') {
      callback({ ok: false, message: 'La pulsera no es válida.' });
      return;
    }
    const braceletCode = normalizeBraceletCode(wristbandId);
    if (!braceletCode) {
      callback({
        ok: false,
        message: `Esa etiqueta no es una pulsera válida (usa PULSERA:01 a PULSERA:${MAX_PLAYERS}).`,
      });
      return;
    }
    const room = rooms.get(roomCode);
    if (!room) {
      callback({ ok: false, message: 'La sala ya no existe.' });
      return;
    }
    const player = room.players.find((item) => item.id === socket.id);
    if (!player) {
      callback({ ok: false, message: 'No se encontró tu jugador en la sala.' });
      return;
    }
    const alreadyUsed = room.players.some(
      (item) => item.id !== socket.id && item.wristbandId === braceletCode,
    );
    if (alreadyUsed) {
      callback({ ok: false, message: `La ${braceletCode.replace(':', ' ').toLowerCase()} ya está registrada por otro jugador.` });
      return;
    }
    player.wristbandId = braceletCode;
    broadcastRoom(room);
    callback({ ok: true, message: `Pulsera ${braceletCode.slice(BRACELET_PREFIX.length)} registrada.` });
  });

  socket.on('callMeeting', (callback) => {
    const room = findRoomOfPlayer(socket.id);

    if (!room || room.phase !== 'playing') {
      callback({ ok: false, message: 'No hay una partida en curso.' });
      return;
    }
    if (room.meetingActive) {
      callback({ ok: false, message: 'Ya hay una reunión en curso.' });
      return;
    }

    const caller = room.players.find((player) => player.id === socket.id);
    if (!caller || !caller.isAlive) {
      callback({ ok: false, message: 'Los jugadores eliminados no pueden convocar reuniones.' });
      return;
    }
    if (rolesByPlayer.get(socket.id) !== 'crewmate') {
      callback({ ok: false, message: 'El impostor no puede convocar reuniones.' });
      return;
    }
    if (room.usedMeetingIds.includes(socket.id)) {
      callback({ ok: false, message: 'Ya usaste tu reunión de emergencia.' });
      return;
    }

    room.usedMeetingIds.push(socket.id);
    startMeeting(room, socket.id, caller.nickname);
    callback({ ok: true, message: 'Reunión de emergencia convocada.' });
  });

  socket.on('castVote', ({ target }, callback) => {
    const room = findRoomOfPlayer(socket.id);
    const meeting = room ? meetingsByRoom.get(room.code) : undefined;

    if (!room || !meeting) {
      callback({ ok: false, message: 'No hay una reunión en curso.' });
      return;
    }

    const voter = room.players.find((player) => player.id === socket.id);
    if (!voter || !voter.isAlive) {
      callback({ ok: false, message: 'Los jugadores eliminados no pueden votar.' });
      return;
    }
    if (meeting.votes.has(socket.id)) {
      callback({ ok: false, message: 'Ya emitiste tu voto.' });
      return;
    }
    if (typeof target !== 'string') {
      callback({ ok: false, message: 'Voto no válido.' });
      return;
    }
    if (target !== 'blank') {
      const candidate = room.players.find((player) => player.id === target);
      if (!candidate || !candidate.isAlive || !candidate.connected || candidate.id === voter.id) {
        callback({ ok: false, message: 'No puedes votar por ese jugador.' });
        return;
      }
    }

    meeting.votes.set(socket.id, target);

    io.to(room.code).emit('meetingVoteProgress', {
      voted: countVotes(room, meeting),
      total: getConnectedAlive(room).length,
    });
    callback({ ok: true, message: 'Voto registrado.' });

    checkMeetingReady(room);
  });

  // El impostor lee la pulsera de la víctima (PULSERA:NN) y la elimina.
  socket.on('eliminatePlayer', (braceletCode) => {
    const room = findRoomOfPlayer(socket.id);

    if (!room || room.phase !== 'playing') {
      socket.emit('taskError', 'No hay una partida activa.');
      return;
    }
    if (room.meetingActive) {
      socket.emit('taskError', 'No puedes eliminar durante una reunión.');
      return;
    }

    const attacker = room.players.find((player) => player.id === socket.id);
    if (!attacker || !attacker.isAlive) {
      socket.emit('taskError', 'No puedes eliminar jugadores.');
      return;
    }
    if (rolesByPlayer.get(socket.id) !== 'impostor') {
      socket.emit('taskError', 'Solo el impostor puede eliminar.');
      return;
    }
    if (typeof braceletCode !== 'string') {
      socket.emit('taskError', 'La pulsera no es válida.');
      return;
    }

    const normalized = normalizeBraceletCode(braceletCode);
    if (!normalized) {
      socket.emit('taskError', 'Esa etiqueta no es una pulsera válida.');
      return;
    }

    const victim = room.players.find((player) => player.wristbandId === normalized);

    if (!victim) {
      socket.emit('taskError', 'Esa pulsera no está registrada en la sala.');
      return;
    }
    if (victim.id === attacker.id) {
      socket.emit('taskError', 'No puedes eliminarte a ti mismo.');
      return;
    }
    if (!victim.isAlive) {
      socket.emit('taskError', 'Ese jugador ya está eliminado.');
      return;
    }
    if (!victim.connected) {
      socket.emit('taskError', 'Ese jugador está desconectado.');
      return;
    }
    if (rolesByPlayer.get(victim.id) !== 'crewmate') {
      socket.emit('taskError', 'No puedes eliminar a ese jugador.');
      return;
    }

    victim.isAlive = false;

    io.to(room.code).emit('playerEliminated', {
      playerId: victim.id,
      nickname: victim.nickname,
    });
    broadcastRoom(room);

    const winner = getEliminationWinner(room);
    if (winner) {
      endGame(room, winner, 'elimination');
    } else {
      checkTaskVictory(room);
    }
  });

  // El jugador escanea el código de un minijuego (NFC o QR). Si es una tarea suya y está
  // pendiente, el cliente abre el minijuego.
  socket.on('scanTaskCode', (code, callback) => {
    const room = findRoomOfPlayer(socket.id);

    if (!room || room.phase !== 'playing') {
      callback({ ok: false, message: 'No hay una partida en curso.' });
      return;
    }
    if (room.meetingActive) {
      callback({ ok: false, message: 'No puedes hacer tareas durante una reunión.' });
      return;
    }
    if (typeof code !== 'string' || !code.trim().startsWith(TASK_CODE_PREFIX)) {
      callback({ ok: false, message: 'Este código no corresponde a un minijuego.' });
      return;
    }

    const type = code.trim().slice(TASK_CODE_PREFIX.length);
    if (!PLAYABLE_TASK_TYPES.has(type)) {
      callback({ ok: false, message: 'Este código no corresponde a un minijuego.' });
      return;
    }

    const task = (tasksByPlayer.get(socket.id) ?? []).find((item) => item.type === type);
    if (!task) {
      callback({ ok: false, message: 'Ese minijuego no está en tu lista de tareas.' });
      return;
    }
    if (task.completed) {
      callback({ ok: false, message: 'Ya completaste esa tarea.' });
      return;
    }

    callback({ ok: true, message: 'Minijuego listo.', taskId: task.id });
  });

  socket.on('completeTask', (taskId) => {
    const room = findRoomOfPlayer(socket.id);

    if (!room) {
      socket.emit('taskError', 'No perteneces a ninguna sala.');
      return;
    }
    if (room.phase !== 'playing') {
      socket.emit('taskError', 'No hay una partida en curso.');
      return;
    }
    if (room.meetingActive) {
      socket.emit('taskError', 'No puedes completar tareas durante una reunión.');
      return;
    }

    const playerTasks = tasksByPlayer.get(socket.id);
    if (!playerTasks) {
      socket.emit('taskError', 'No se encontraron tus tareas.');
      return;
    }

    const task = playerTasks.find((item) => item.id === taskId);
    if (!task) {
      socket.emit('taskError', 'Esta tarea no te pertenece.');
      return;
    }
    if (!PLAYABLE_TASK_TYPES.has(task.type)) {
      socket.emit('taskError', 'Este tipo de tarea todavía no está disponible.');
      return;
    }
    if (task.completed) {
      socket.emit('taskError', 'Esta tarea ya fue completada.');
      return;
    }

    task.completed = true;
    tasksByPlayer.set(socket.id, playerTasks);

    // Actualiza el progreso de todos y confirma al jugador.
    broadcastRoom(room);
    socket.emit('taskCompleted', { taskId: task.id, tasks: playerTasks });

    checkTaskVictory(room);
  });

  socket.on('startGame', (callback) => {
    const roomCode = socket.data.roomCode;
    const room = roomCode ? rooms.get(roomCode) : undefined;

    if (!room) {
      callback({ ok: false, message: 'La sala ya no existe.' });
      return;
    }
    if (room.hostId !== socket.id) {
      callback({ ok: false, message: 'Solo el anfitrión puede iniciar la partida.' });
      return;
    }
    if (room.phase !== 'lobby') {
      callback({ ok: false, message: 'La partida ya ha comenzado.' });
      return;
    }
    if (room.players.length < MIN_PLAYERS || room.players.length > MAX_PLAYERS) {
      callback({
        ok: false,
        message: `Se necesitan entre ${MIN_PLAYERS} y ${MAX_PLAYERS} jugadores.`,
      });
      return;
    }

    const unregisteredPlayer = room.players.find((player) => !player.wristbandId);
    if (unregisteredPlayer) {
      callback({
        ok: false,
        message: `${unregisteredPlayer.nickname} todavía no ha registrado su pulsera.`,
      });
      return;
    }

    const impostorIndex = Math.floor(Math.random() * room.players.length);

    for (const player of room.players) {
      player.isAlive = true;
    }

    room.usedMeetingIds = [];
    room.meetingActive = false;
    room.lastResult = null;

    for (const [index, player] of room.players.entries()) {
      const role: Role = index === impostorIndex ? 'impostor' : 'crewmate';
      rolesByPlayer.set(player.id, role);
      // Todos reciben tareas; las del impostor son solo visuales.
      tasksByPlayer.set(player.id, assignRandomTasks(8));
    }

    room.phase = 'playing';
    callback({ ok: true, message: '¡La partida ha comenzado!' });
    broadcastRoom(room);

    for (const player of room.players) {
      const role = rolesByPlayer.get(player.id);
      const tasks = tasksByPlayer.get(player.id);
      if (role && tasks) {
        io.to(player.id).emit('roleAssigned', { role, tasks });
      }
    }

    console.log(`Partida iniciada: ${room.code}`);
  });

  socket.on('restartGame', (callback) => {
    const roomCode = socket.data.roomCode;
    const room = roomCode ? rooms.get(roomCode) : undefined;

    if (!room) {
      callback({ ok: false, message: 'La sala ya no existe.' });
      return;
    }
    if (room.hostId !== socket.id) {
      callback({ ok: false, message: 'Solo el anfitrión puede iniciar otra partida.' });
      return;
    }
    if (room.phase !== 'finished') {
      callback({ ok: false, message: 'La partida todavía no ha terminado.' });
      return;
    }

    clearMeeting(room.code);

    for (const player of room.players) {
      rolesByPlayer.delete(player.id);
      tasksByPlayer.delete(player.id);
      player.isAlive = true;
    }

    room.usedMeetingIds = [];
    room.meetingActive = false;
    room.lastResult = null;
    room.phase = 'lobby';

    broadcastRoom(room);
    io.to(room.code).emit('gameRestarted');
    callback({ ok: true, message: 'Nueva partida preparada.' });
  });

  socket.on('createSession', ({ nickname, meetingDurationSeconds }, callback) => {
    const normalizedNickname = normalizeNickname(nickname);
    const nicknameError = getNicknameError(normalizedNickname);

    if (nicknameError) {
      callback({ ok: false, message: nicknameError });
      return;
    }
    if (socket.data.roomCode) {
      callback({ ok: false, message: 'Ya estás dentro de una sala.' });
      return;
    }

    const code = generateRoomCode();
    const room: Room = {
      code,
      hostId: socket.id,
      players: [],
      phase: 'lobby',
      meetingDurationSeconds: clampMeetingDuration(meetingDurationSeconds),
      usedMeetingIds: [],
      meetingActive: false,
      lastResult: null,
    };

    rooms.set(code, room);
    registerPlayer(socket, room, normalizedNickname, true, callback);
    console.log(`Sala creada: ${code}`);
  });

  socket.on('joinSession', ({ nickname, code }, callback) => {
    const normalizedNickname = normalizeNickname(nickname);
    const normalizedCode = code.trim().toUpperCase();
    const nicknameError = getNicknameError(normalizedNickname);

    if (nicknameError) {
      callback({ ok: false, message: nicknameError });
      return;
    }
    if (socket.data.roomCode) {
      callback({ ok: false, message: 'Ya estás dentro de una sala.' });
      return;
    }

    const room = rooms.get(normalizedCode);
    if (!room) {
      callback({ ok: false, message: 'No existe una sala con ese código.' });
      return;
    }
    if (room.players.length >= MAX_PLAYERS) {
      callback({ ok: false, message: 'La sala está llena.' });
      return;
    }
    if (room.phase !== 'lobby') {
      callback({ ok: false, message: 'La partida ya ha comenzado.' });
      return;
    }

    const duplicateNickname = room.players.some(
      (player) => player.nickname.toLowerCase() === normalizedNickname.toLowerCase(),
    );
    if (duplicateNickname) {
      callback({ ok: false, message: 'Ese apodo ya está siendo utilizado en la sala.' });
      return;
    }

    registerPlayer(socket, room, normalizedNickname, false, callback);
  });

  // Recupera la sesión de un jugador que refrescó la página o perdió la conexión.
  socket.on('rejoinSession', ({ token }, callback) => {
    const session = typeof token === 'string' ? sessionsByToken.get(token) : undefined;
    const room = session ? rooms.get(session.roomCode) : undefined;

    if (!session || !room) {
      if (typeof token === 'string') sessionsByToken.delete(token);
      callback({ ok: false, message: 'No hay una sesión que recuperar.' });
      return;
    }

    const player = room.players.find((item) => item.id === session.playerId);
    if (!player) {
      sessionsByToken.delete(token);
      callback({ ok: false, message: 'Ya no formas parte de esa sala.' });
      return;
    }

    cancelDisconnectTimer(token);

    const oldId = session.playerId;
    const newId = socket.id;

    transferPlayerIdentity(room, oldId, newId);
    session.playerId = newId;

    const current = room.players.find((item) => item.id === newId);
    if (current) current.connected = true;

    socket.join(room.code);
    socket.data.roomCode = room.code;
    socket.data.token = token;

    // Al reconectarse, la meta de tareas se recalcula y se envía a todos.
    broadcastRoom(room);
    checkMeetingReady(room);

    callback({
      ok: true,
      room,
      playerId: newId,
      isHost: room.hostId === newId,
      role: rolesByPlayer.get(newId) ?? null,
      tasks: tasksByPlayer.get(newId) ?? [],
    });
  });

  socket.on('leaveSession', () => {
    const { roomCode, token } = socket.data;

    if (token) {
      cancelDisconnectTimer(token);
      sessionsByToken.delete(token);
    }

    if (roomCode) {
      const room = rooms.get(roomCode);

      if (room && room.phase === 'playing') {
        // Salir a mitad de partida cuenta como eliminación, no como salida limpia.
        markPlayerGone(room, socket.id);
      } else {
        removePlayer(socket.id, roomCode);
      }

      socket.leave(roomCode);
    }

    delete socket.data.roomCode;
    delete socket.data.token;
  });

  socket.on('disconnect', () => {
    handleDisconnect(socket);
    console.log(`Cliente desconectado: ${socket.id}`);
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor disponible en http://localhost:${PORT}`);
});

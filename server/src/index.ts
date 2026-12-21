import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { assignRandomTasks, type PlayerTask } from './game/tasks.js';

type Player = {
  id: string;
  nickname: string;
  isHost: boolean;
  wristbandId?: string;
  isAlive: boolean;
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
};

type Meeting = {
  callerId: string;
  endsAt: number;
  votes: Map<string, string>; // voterId -> targetId | 'blank'
  timer: ReturnType<typeof setTimeout>;
};

type Ack = (result: { ok: boolean; message: string }) => void;

type SessionResult =
  | { ok: true; room: Room; playerId: string; isHost: boolean }
  | { ok: false; message: string };

type ClientToServerEvents = {
  eliminatePlayer: (wristbandId: string) => void;
  completeTask: (taskId: string) => void;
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

type SocketData = { roomCode?: string };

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

const CODE_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 10;
// Duración de las reuniones: 5 min por defecto, configurable entre 1 y 10 min.
const DEFAULT_MEETING_SECONDS = 300;
const MIN_MEETING_SECONDS = 60;
const MAX_MEETING_SECONDS = 600;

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

function broadcastRoom(room: Room): void {
  io.to(room.code).emit('sessionUpdated', room);
}

function findRoomOfPlayer(socketId: string): Room | undefined {
  return [...rooms.values()].find((room) =>
    room.players.some((player) => player.id === socketId),
  );
}

function getAlivePlayers(room: Room): Player[] {
  return room.players.filter((player) => player.isAlive);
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
    candidates: getAlivePlayers(room).map((player) => ({
      id: player.id,
      nickname: player.nickname,
    })),
  });

  broadcastRoom(room);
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

  for (const target of meeting.votes.values()) {
    if (target === 'blank') {
      blankVotes++;
    } else {
      counts.set(target, (counts.get(target) ?? 0) + 1);
    }
  }

  // Ordenamos todas las opciones, incluida la votación en blanco.
  const ranking: [string, number][] = [
    ['blank', blankVotes],
    ...counts.entries(),
  ].sort((a, b) => b[1] - a[1]);

  const [topOption, topCount] = ranking[0];
  const second = ranking[1];
  const tie = second !== undefined && second[1] === topCount && topCount > 0;

  // Solo se expulsa si un jugador supera en votos a todas las demás opciones.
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
    if (winner) endGame(room, winner, 'elimination');
  }
}

function removePlayer(socketId: string, roomCode?: string): void {
  rolesByPlayer.delete(socketId);
  tasksByPlayer.delete(socketId);

  if (!roomCode) return;
  const room = rooms.get(roomCode);
  if (!room) return;

  room.players = room.players.filter((player) => player.id !== socketId);
  room.usedMeetingIds = room.usedMeetingIds.filter((id) => id !== socketId);

  if (room.players.length === 0) {
    clearMeeting(roomCode);
    rooms.delete(roomCode);
    console.log(`Sala eliminada: ${roomCode}`);
    return;
  }

  if (!room.players.some((player) => player.id === room.hostId)) {
    room.hostId = room.players[0].id;
    room.players = room.players.map((player) => ({
      ...player,
      isHost: player.id === room.hostId,
    }));
  }

  broadcastRoom(room);

  const meeting = meetingsByRoom.get(roomCode);
  if (meeting && meeting.votes.size >= getAlivePlayers(room).length) {
    resolveMeeting(roomCode);
    return;
  }

  if (room.phase === 'playing') {
    const winner = getEliminationWinner(room);
    if (winner) endGame(room, winner, 'elimination');
  }
}

function registerPlayer(
  socket: GameSocket,
  room: Room,
  nickname: string,
  isHost: boolean,
  callback: (result: SessionResult) => void,
): void {
  room.players.push({ id: socket.id, nickname, isHost, isAlive: true });
  socket.join(room.code);
  socket.data.roomCode = room.code;
  broadcastRoom(room);
  callback({ ok: true, room, playerId: socket.id, isHost });
}

io.on('connection', (socket) => {
  console.log(`Cliente conectado: ${socket.id}`);

  socket.on('registerWristband', ({ wristbandId }, callback) => {
    const roomCode = socket.data.roomCode;
    if (!roomCode) {
      callback({ ok: false, message: 'No estás dentro de una sala.' });
      return;
    }
    if (typeof wristbandId !== 'string') {
      callback({ ok: false, message: 'El identificador de la pulsera no es válido.' });
      return;
    }
    const normalizedId = wristbandId.trim().toUpperCase();
    if (normalizedId.length < 3 || normalizedId.length > 64) {
      callback({ ok: false, message: 'El identificador debe tener entre 3 y 64 caracteres.' });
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
      (item) => item.id !== socket.id && item.wristbandId === normalizedId,
    );
    if (alreadyUsed) {
      callback({ ok: false, message: 'Esta pulsera ya está registrada por otro jugador.' });
      return;
    }
    player.wristbandId = normalizedId;
    broadcastRoom(room);
    callback({ ok: true, message: 'Pulsera registrada correctamente.' });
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
      if (!candidate || !candidate.isAlive || candidate.id === voter.id) {
        callback({ ok: false, message: 'No puedes votar por ese jugador.' });
        return;
      }
    }

    meeting.votes.set(socket.id, target);

    const total = getAlivePlayers(room).length;
    io.to(room.code).emit('meetingVoteProgress', {
      voted: meeting.votes.size,
      total,
    });
    callback({ ok: true, message: 'Voto registrado.' });

    // Si todos los jugadores vivos han votado, la reunión termina antes de tiempo.
    if (meeting.votes.size >= total) {
      resolveMeeting(room.code);
    }
  });

  socket.on('eliminatePlayer', (wristbandId) => {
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
    if (typeof wristbandId !== 'string' || !wristbandId.trim()) {
      socket.emit('taskError', 'El identificador de la pulsera no es válido.');
      return;
    }

    const normalizedWristbandId = wristbandId.trim().toUpperCase();
    const victim = room.players.find(
      (player) => player.wristbandId === normalizedWristbandId,
    );

    if (!victim) {
      socket.emit('taskError', 'No se encontró esa pulsera en la sala.');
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
    if (winner) endGame(room, winner, 'elimination');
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
    if (task.type !== 'connect-wires') {
      socket.emit('taskError', 'Este tipo de tarea todavía no está disponible.');
      return;
    }
    if (task.completed) {
      socket.emit('taskError', 'Esta tarea ya fue completada.');
      return;
    }

    task.completed = true;
    tasksByPlayer.set(socket.id, playerTasks);

    const crewmates = room.players.filter(
      (player) => rolesByPlayer.get(player.id) === 'crewmate',
    );
    const totalTasks = crewmates.reduce(
      (total, player) => total + (tasksByPlayer.get(player.id)?.length ?? 0),
      0,
    );
    const completedTasks = crewmates.reduce(
      (total, player) =>
        total + (tasksByPlayer.get(player.id) ?? []).filter((item) => item.completed).length,
      0,
    );

    io.to(room.code).emit('taskProgressUpdated', {
      completed: completedTasks,
      total: totalTasks,
    });
    socket.emit('taskCompleted', { taskId: task.id, tasks: playerTasks });

    if (totalTasks > 0 && completedTasks === totalTasks) {
      endGame(room, 'crewmates', 'tasks');
    }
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
    if (room.players.length < 4 || room.players.length > 10) {
      callback({ ok: false, message: 'Se necesitan entre 4 y 10 jugadores.' });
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

    for (const [index, player] of room.players.entries()) {
      const role: Role = index === impostorIndex ? 'impostor' : 'crewmate';
      rolesByPlayer.set(player.id, role);
      tasksByPlayer.set(player.id, role === 'crewmate' ? assignRandomTasks(8) : []);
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

  // Vuelve la sala al lobby para una nueva partida, conservando jugadores y pulseras.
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

  socket.on('leaveSession', () => {
    const roomCode = socket.data.roomCode;
    removePlayer(socket.id, roomCode);
    if (roomCode) {
      socket.leave(roomCode);
      delete socket.data.roomCode;
    }
  });

  socket.on('disconnect', () => {
    removePlayer(socket.id, socket.data.roomCode);
    console.log(`Cliente desconectado: ${socket.id}`);
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor disponible en http://localhost:${PORT}`);
});

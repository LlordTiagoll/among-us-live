
import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import {
  assignRandomTasks,
  type PlayerTask,
} from './game/tasks.js';

type Player = {
  id: string;
  nickname: string;
  isHost: boolean;
  wristbandId?: string;
  isAlive: boolean;
};

type GamePhase = 'lobby' | 'playing' | 'finished';

type Role = 'impostor' | 'crewmate';

type InterServerEvents = {};

type Room = {
  code: string;
  hostId: string;
  players: Player[];
  phase?: GamePhase;
};

type SessionResult =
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
      playerEliminated: (data: {
      playerId: string;
      nickname: string;
    }) => void;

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

  roleAssigned: (data: {
    role: Role;
    tasks: PlayerTask[];
    }) => void;
    sessionUpdated: (room: Room) => void;
    };

type SocketData = {
  roomCode?: string;
};

const app = express();
const httpServer = createServer(app);
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>(httpServer, {
  cors: {
    origin: true,
  },
});

const rooms = new Map<string, Room>();
const rolesByPlayer = new Map<string, Role>();
const tasksByPlayer = new Map<string, PlayerTask[]>();
const CODE_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 10;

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
      () =>
        CODE_CHARACTERS[
          Math.floor(Math.random() * CODE_CHARACTERS.length)
        ],
    ).join('');
  } while (rooms.has(code));

  return code;
}

function normalizeNickname(nickname: string): string {
  return nickname.trim().slice(0, 20);
}

function getNicknameError(nickname: string): string | null {
  if (!nickname) {
    return 'El apodo es obligatorio.';
  }

  if (nickname.length < 2) {
    return 'El apodo debe tener al menos 2 caracteres.';
  }

  return null;
}

function broadcastRoom(room: Room): void {
  io.to(room.code).emit('sessionUpdated', room);
}

function removePlayer(socketId: string, roomCode?: string): void {
  rolesByPlayer.delete(socketId);
  tasksByPlayer.delete(socketId);

  if (!roomCode) return;
  const room = rooms.get(roomCode);
  if (!room) return;

  room.players = room.players.filter(
    (player) => player.id !== socketId,
  );

  if (room.players.length === 0) {
    rooms.delete(roomCode);
    console.log(`Sala eliminada: ${roomCode}`);
    return;
  }

  // Si sale el anfitrión, el siguiente jugador pasa a serlo.
  if (!room.players.some((player) => player.id === room.hostId)) {
    room.hostId = room.players[0].id;

    room.players = room.players.map((player) => ({
      ...player,
      isHost: player.id === room.hostId,
    }));
  }

  broadcastRoom(room);
}

function registerPlayer(
  socket: Socket<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >,
  room: Room,
  nickname: string,
  isHost: boolean,
  callback: (result: SessionResult) => void,
): void {
  const player: Player = {
      id: socket.id,
      nickname,
      isHost: true,
      isAlive: true,
    };

  room.players.push(player);

  socket.join(room.code);
  socket.data.roomCode = room.code;

  broadcastRoom(room);

  callback({
    ok: true,
    room,
    playerId: socket.id,
    isHost,
  });
}

io.on('connection', (socket) => {

  console.log(`Cliente conectado: ${socket.id}`);
  socket.on('registerWristband', ({ wristbandId }, callback) => {
  const roomCode = socket.data.roomCode;

    
  socket.on('eliminatePlayer', (wristbandId) => {
      const room = [...rooms.values()].find((currentRoom) =>
        currentRoom.players.some((player) => player.id === socket.id),
      );

      if (!room || room.phase !== 'playing') {
        socket.emit('taskError', 'No hay una partida activa.');
        return;
      }

      const attacker = room.players.find(
        (player) => player.id === socket.id,
      );

      if (!attacker || !attacker.isAlive) {
        socket.emit('taskError', 'No puedes eliminar jugadores.');
        return;
      }

      if (rolesByPlayer.get(socket.id) !== 'impostor') {
        socket.emit('taskError', 'Solo el impostor puede eliminar.');
        return;
      }

      const normalizedWristbandId = wristbandId.trim().toUpperCase();

      if (!normalizedWristbandId) {
        socket.emit('taskError', 'El identificador de la pulsera no es válido.');
        return;
      }

      const victim = room.players.find(
        (player) =>
          player.wristbandId === normalizedWristbandId,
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

      // El servidor establece el estado oficial de la víctima.
      victim.isAlive = false;

      io.to(room.code).emit('playerEliminated', {
        playerId: victim.id,
        nickname: victim.nickname,
      });

      broadcastRoom(room);

      // Comprobar la condición de victoria del impostor.
      const aliveImpostors = room.players.filter(
        (player) =>
          player.isAlive &&
          rolesByPlayer.get(player.id) === 'impostor',
      ).length;

      const aliveCrewmates = room.players.filter(
        (player) =>
          player.isAlive &&
          rolesByPlayer.get(player.id) === 'crewmate',
      ).length;

      if (aliveImpostors > 0 && aliveImpostors >= aliveCrewmates) {
        room.phase = 'finished';

        broadcastRoom(room);

        io.to(room.code).emit('gameEnded', {
          winner: 'impostor',
          reason: 'elimination',
        });
      }
    });

    socket.on('completeTask', (taskId) => {
    // Buscar la sala a la que pertenece el jugador.
    const room = [...rooms.values()].find((currentRoom) =>
        currentRoom.players.some((player) => player.id === socket.id),
    );

    if (!room) {
        socket.emit('taskError', 'No perteneces a ninguna sala.');
        return;
    }

    if (room.phase !== 'playing') {
        socket.emit('taskError', 'No hay una partida en curso.');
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
        socket.emit(
        'taskError',
        'Este tipo de tarea todavía no está disponible.',
        );
        return;
    }

    if (task.completed) {
        socket.emit('taskError', 'Esta tarea ya fue completada.');
        return;
    }

    // El servidor actualiza el estado oficial.
    task.completed = true;

    tasksByPlayer.set(socket.id, playerTasks);

    const crewmates = room.players.filter(
      (player) => rolesByPlayer.get(player.id) === 'crewmate',
    );

    const totalTasks = crewmates.reduce((total, player) => {
      return total + (tasksByPlayer.get(player.id)?.length ?? 0);
    }, 0);

    const completedTasks = crewmates.reduce((total, player) => {
      const tasks = tasksByPlayer.get(player.id) ?? [];

      return total + tasks.filter((item) => item.completed).length;
    }, 0);

    // Compartir únicamente el contador global, nunca las tareas privadas.
    io.to(room.code).emit('taskProgressUpdated', {
      completed: completedTasks,
      total: totalTasks,
    });

    // Comprobar la condición de victoria en el servidor.
    if (totalTasks > 0 && completedTasks === totalTasks) {
      room.phase = 'finished';

      broadcastRoom(room);

      io.to(room.code).emit('gameEnded', {
        winner: 'crewmates',
        reason: 'tasks',
      });
    }


    // Confirmar el resultado únicamente al jugador correspondiente.
    socket.emit('taskCompleted', {
        taskId: task.id,
        tasks: playerTasks,
    });
    });


  if (!roomCode) {
    callback({
      ok: false,
      message: 'No estás dentro de una sala.',
    });
    return;
  }

  if (typeof wristbandId !== 'string') {
    callback({
      ok: false,
      message: 'El identificador de la pulsera no es válido.',
    });
    return;
  }

  const normalizedId = wristbandId.trim().toUpperCase();

  if (normalizedId.length < 3 || normalizedId.length > 64) {
    callback({
      ok: false,
      message: 'El identificador debe tener entre 3 y 64 caracteres.',
    });
    return;
  }

  const room = rooms.get(roomCode);

  if (!room) {
    callback({
      ok: false,
      message: 'La sala ya no existe.',
    });
    return;
  }

  const player = room.players.find(
    (item) => item.id === socket.id,
  );

  if (!player) {
    callback({
      ok: false,
      message: 'No se encontró tu jugador en la sala.',
    });
    return;
  }

  const alreadyUsed = room.players.some(
    (item) =>
      item.id !== socket.id &&
      item.wristbandId === normalizedId,
  );

  if (alreadyUsed) {
    callback({
      ok: false,
      message: 'Esta pulsera ya está registrada por otro jugador.',
    });
    return;
  }

  player.wristbandId = normalizedId;

  broadcastRoom(room);

  callback({
        ok: true,
        message: 'Pulsera registrada correctamente.',
    });
    });
    socket.on('startGame', (callback) => {
      
    const roomCode = socket.data.roomCode;

    if (!roomCode) {
        callback({
        ok: false,
        message: 'No estás dentro de una sala.',
        });
        return;
    }

    const room = rooms.get(roomCode);

    if (!room) {
      
        callback({
        ok: false,
        message: 'La sala ya no existe.',
        });
        return;
    }

    if (room.hostId !== socket.id) { 
        callback({
        ok: false,
        message: 'Solo el anfitrión puede iniciar la partida.',
        });
        return;
    }

    if (room.phase !== 'lobby') {
        callback({
        ok: false,
        message: 'La partida ya ha comenzado.',
        });
        return;
    }

    if (room.players.length < 4 || room.players.length > 10) {
        callback({
        ok: false,
        message: 'Se necesitan entre 4 y 10 jugadores.',
        });
        return;
    }

    const unregisteredPlayer = room.players.find(
        (player) => !player.wristbandId,
    );

    if (unregisteredPlayer) {
        callback({
        ok: false,
        message: `${unregisteredPlayer.nickname} todavía no ha registrado su pulsera.`,
        });
        return;
    }

    const impostorIndex = Math.floor(
        Math.random() * room.players.length,
    );

    for (const [index, player] of room.players.entries()) {
        room.players.forEach((player) => {
          player.isAlive = true;
        });
        const role: Role =
            index === impostorIndex ? 'impostor' : 'crewmate';

        rolesByPlayer.set(player.id, role);

        const tasks =
            role === 'crewmate'
            ? assignRandomTasks(8)
            : [];

        tasksByPlayer.set(player.id, tasks);
    }

    room.phase = 'playing';

    // Primero confirmamos el inicio al anfitrión.
    callback({
        ok: true,
        message: '¡La partida ha comenzado!',
    });

    // Actualizamos el estado público de la sala.
    broadcastRoom(room);

    // Enviamos cada rol únicamente a su propietario.
    for (const player of room.players) {
        const role = rolesByPlayer.get(player.id);
        const tasks = tasksByPlayer.get(player.id);

        if (role && tasks) {
            io.to(player.id).emit('roleAssigned', {
            role,
            tasks,
            });
        }
    }

    console.log(`Partida iniciada: ${room.code}`);
    });
  socket.on('createSession', ({ nickname }, callback) => {
    const normalizedNickname = normalizeNickname(nickname);
    const nicknameError = getNicknameError(normalizedNickname);

    if (nicknameError) {
      callback({ ok: false, message: nicknameError });
      return;
    }

    // Evita que una conexión cree varias salas sin salir de la anterior.
    if (socket.data.roomCode) {
      callback({
        ok: false,
        message: 'Ya estás dentro de una sala.',
      });
      return;
    }

    const code = generateRoomCode();

    const room: Room = {
        code,
        hostId: socket.id,
        players: [],
        phase: 'lobby',
        };

    rooms.set(code, room);

    registerPlayer(
      socket,
      room,
      normalizedNickname,
      true,
      callback,
    );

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
      callback({
        ok: false,
        message: 'Ya estás dentro de una sala.',
      });
      return;
    }

    const room = rooms.get(normalizedCode);

    if (!room) {
      callback({
        ok: false,
        message: 'No existe una sala con ese código.',
      });
      return;
    }

    if (room.players.length >= MAX_PLAYERS) {
      callback({
        ok: false,
        message: 'La sala está llena.',
      });
      return;
    }
    if (room.phase !== 'lobby') {
        callback({
            ok: false,
            message: 'La partida ya ha comenzado.',
        });
        return;
        }

    const duplicateNickname = room.players.some(
      (player) =>
        player.nickname.toLowerCase() ===
        normalizedNickname.toLowerCase(),
    );

    if (duplicateNickname) {
      callback({
        ok: false,
        message: 'Ese apodo ya está siendo utilizado en la sala.',
      });
      return;
    }

    registerPlayer(
      socket,
      room,
      normalizedNickname,
      false,
      callback,
    );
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

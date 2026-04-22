import express from "express";
import http from "node:http";
import process from "node:process";
import { Server } from "socket.io";

const PORT = Number(process.env.PORT || 3001);
const BOARD_SIZE = 15;
const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;
const DIRECTIONS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

function createBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(EMPTY));
}

function countInDirection(board, row, col, dr, dc, player) {
  let count = 0;
  let r = row + dr;
  let c = col + dc;
  while (
    r >= 0 &&
    r < BOARD_SIZE &&
    c >= 0 &&
    c < BOARD_SIZE &&
    board[r][c] === player
  ) {
    count += 1;
    r += dr;
    c += dc;
  }
  return count;
}

function checkWin(board, row, col, player) {
  return DIRECTIONS.some(([dr, dc]) => {
    const total =
      1 +
      countInDirection(board, row, col, dr, dc, player) +
      countInDirection(board, row, col, -dr, -dc, player);
    return total >= 5;
  });
}

function isBoardFull(board) {
  return board.every((line) => line.every((cell) => cell !== EMPTY));
}

function createRoomState() {
  return {
    board: createBoard(),
    currentPlayer: BLACK,
    winner: null,
    lastMove: null,
    players: { black: null, white: null },
  };
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
});
const rooms = new Map();

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

function getOrCreateRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, createRoomState());
  }
  return rooms.get(roomId);
}

function getRole(room, socketId) {
  if (room.players.black === socketId) return "black";
  if (room.players.white === socketId) return "white";
  return "spectator";
}

function serializeRoom(room) {
  const connectedPlayers = Number(Boolean(room.players.black)) + Number(Boolean(room.players.white));
  return {
    board: room.board,
    currentPlayer: room.currentPlayer,
    winner: room.winner,
    lastMove: room.lastMove,
    connectedPlayers,
  };
}

function emitRoomState(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  io.to(roomId).emit("room_state", serializeRoom(room));
}

io.on("connection", (socket) => {
  socket.on("join_room", ({ roomId }) => {
    const safeRoomId = String(roomId || "default").trim() || "default";
    const room = getOrCreateRoom(safeRoomId);

    socket.join(safeRoomId);
    socket.data.roomId = safeRoomId;

    let role = "spectator";
    if (!room.players.black) {
      room.players.black = socket.id;
      role = "black";
    } else if (!room.players.white) {
      room.players.white = socket.id;
      role = "white";
    }

    socket.data.role = role;
    socket.emit("joined_room", { roomId: safeRoomId, role });
    emitRoomState(safeRoomId);
  });

  socket.on("place_stone", ({ row, col }) => {
    const roomId = socket.data.roomId;
    if (!roomId) return;

    const room = rooms.get(roomId);
    if (!room) return;

    const role = getRole(room, socket.id);
    if (role !== "black" && role !== "white") return;
    if (room.winner !== null) return;

    const player = role === "black" ? BLACK : WHITE;
    if (room.currentPlayer !== player) return;
    if (!Number.isInteger(row) || !Number.isInteger(col)) return;
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return;
    if (room.board[row][col] !== EMPTY) return;

    room.board[row][col] = player;
    room.lastMove = { row, col, player };

    if (checkWin(room.board, row, col, player)) {
      room.winner = player;
      emitRoomState(roomId);
      return;
    }

    if (isBoardFull(room.board)) {
      room.winner = 0;
      emitRoomState(roomId);
      return;
    }

    room.currentPlayer = player === BLACK ? WHITE : BLACK;
    emitRoomState(roomId);
  });

  socket.on("request_rematch", () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    room.board = createBoard();
    room.currentPlayer = BLACK;
    room.winner = null;
    room.lastMove = null;
    emitRoomState(roomId);
  });

  socket.on("disconnect", () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    if (room.players.black === socket.id) {
      room.players.black = null;
    }
    if (room.players.white === socket.id) {
      room.players.white = null;
    }

    if (!room.players.black && !room.players.white) {
      rooms.delete(roomId);
      return;
    }

    emitRoomState(roomId);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Omok socket server listening on http://0.0.0.0:${PORT}`);
});

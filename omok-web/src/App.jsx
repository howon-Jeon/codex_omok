import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import "./App.css";
import {
  BLACK,
  BOARD_SIZE,
  EMPTY,
  WHITE,
  checkWin,
  createBoard,
  getAIMove,
  isBoardFull,
} from "./game/omok";

const starPointSet = new Set(["3,3", "3,11", "7,7", "11,3", "11,11"]);

function getStoneLabel(player) {
  if (player === BLACK) return "흑";
  if (player === WHITE) return "백";
  return "-";
}

function getResultMessage(winner) {
  if (winner === BLACK) return "흑 승리";
  if (winner === WHITE) return "백 승리";
  return "무승부";
}

function getResultDetail(mode, winner, myRole) {
  if (winner === 0) return "판이 가득 차서 무승부입니다.";

  if (mode === "solo") {
    if (winner === BLACK) return "축하합니다! AI를 이겼습니다.";
    return "AI가 승리했습니다. 다시 도전해보세요.";
  }

  if (myRole === "spectator") return "관전 중인 게임이 종료되었습니다.";

  const myStone = myRole === "black" ? BLACK : WHITE;
  if (winner === myStone) return "축하합니다! 승리했습니다.";
  return "아쉽지만 패배했습니다. 다시 도전해보세요.";
}

function cloneBoardWithMove(board, row, col, player) {
  return board.map((line, idx) => {
    if (idx !== row) return line;
    const copied = [...line];
    copied[col] = player;
    return copied;
  });
}

function getSocketUrl() {
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  if (typeof window === "undefined") return "http://localhost:3001";
  return `${window.location.protocol}//${window.location.hostname}:3001`;
}

function App() {
  const [mode, setMode] = useState("menu");
  const [board, setBoard] = useState(createBoard);
  const [currentPlayer, setCurrentPlayer] = useState(BLACK);
  const [winner, setWinner] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [roomCodeInput, setRoomCodeInput] = useState("room-1");
  const [activeRoomCode, setActiveRoomCode] = useState("room-1");
  const [myRole, setMyRole] = useState("spectator");
  const [connectedPlayers, setConnectedPlayers] = useState(0);
  const [isSocketConnected, setIsSocketConnected] = useState(false);

  const socketRef = useRef(null);

  const gridIndices = useMemo(
    () => Array.from({ length: BOARD_SIZE }, (_, index) => index),
    [],
  );

  const isGameOver = winner !== null;
  const isSolo = mode === "solo";
  const isMulti = mode === "multi";

  useEffect(() => {
    if (!isMulti) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return undefined;
    }

    const socket = io(getSocketUrl(), {
      transports: ["websocket"],
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setIsSocketConnected(true);
      socket.emit("join_room", { roomId: activeRoomCode });
      setStatusText("서버에 연결되었습니다.");
    });

    socket.on("disconnect", () => {
      setIsSocketConnected(false);
      setStatusText("서버 연결이 끊어졌습니다. 재연결 중...");
    });

    socket.on("joined_room", ({ role, roomId }) => {
      setMyRole(role);
      setActiveRoomCode(roomId);
      if (role === "black") setStatusText("흑으로 입장했습니다.");
      else if (role === "white") setStatusText("백으로 입장했습니다.");
      else setStatusText("관전자 모드로 입장했습니다.");
    });

    socket.on("room_state", (payload) => {
      setBoard(payload.board);
      setCurrentPlayer(payload.currentPlayer);
      setWinner(payload.winner);
      setLastMove(payload.lastMove);
      setConnectedPlayers(payload.connectedPlayers ?? 0);
      setAiThinking(false);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [activeRoomCode, isMulti]);

  const gameStateText = useMemo(() => {
    if (mode === "menu") return "모드를 선택하세요.";

    if (isMulti) {
      if (!isSocketConnected) return "서버 연결 중입니다...";
      if (connectedPlayers < 2) return "상대 플레이어 접속 대기 중...";
      if (isGameOver) return getResultMessage(winner);

      const turnText = `현재 턴: ${getStoneLabel(currentPlayer)}`;
      if (myRole === "spectator") return `${turnText} (관전자)`;

      const myStone = myRole === "black" ? BLACK : WHITE;
      return myStone === currentPlayer ? `${turnText} (내 차례)` : turnText;
    }

    if (isGameOver) return getResultMessage(winner);
    if (aiThinking) return "AI가 생각 중입니다...";
    return `현재 턴: ${getStoneLabel(currentPlayer)}`;
  }, [
    aiThinking,
    connectedPlayers,
    currentPlayer,
    isGameOver,
    isMulti,
    isSocketConnected,
    mode,
    myRole,
    winner,
  ]);

  function resetSoloState() {
    setBoard(createBoard());
    setCurrentPlayer(BLACK);
    setWinner(null);
    setLastMove(null);
    setAiThinking(false);
  }

  function resetGame(nextMode = mode) {
    if (nextMode === "multi") {
      socketRef.current?.emit("request_rematch");
      return;
    }

    resetSoloState();
    setStatusText("");
  }

  function startSolo() {
    setMode("solo");
    resetSoloState();
    setStatusText("");
  }

  function startMulti() {
    const safeRoomCode = roomCodeInput.trim() || "room-1";
    setActiveRoomCode(safeRoomCode);
    setMode("multi");
    setBoard(createBoard());
    setCurrentPlayer(BLACK);
    setWinner(null);
    setLastMove(null);
    setAiThinking(false);
    setStatusText("서버 연결을 시작합니다...");
  }

  function applyMove(row, col, player, source = "user") {
    const nextBoard = cloneBoardWithMove(board, row, col, player);
    setBoard(nextBoard);
    setLastMove({ row, col, player });

    if (checkWin(nextBoard, row, col, player)) {
      setWinner(player);
      return;
    }

    if (isBoardFull(nextBoard)) {
      setWinner(0);
      return;
    }

    const nextPlayer = player === BLACK ? WHITE : BLACK;
    setCurrentPlayer(nextPlayer);

    if (isSolo && source !== "ai") {
      runAIMove(nextBoard, nextPlayer);
    }
  }

  function runAIMove(nextBoard, aiPlayer) {
    setAiThinking(true);
    window.setTimeout(() => {
      const move = getAIMove(nextBoard, aiPlayer);
      setAiThinking(false);
      if (!move) {
        setWinner(0);
        return;
      }

      setBoard((currentBoard) => {
        if (currentBoard[move.row][move.col] !== EMPTY) return currentBoard;

        const aiBoard = cloneBoardWithMove(
          currentBoard,
          move.row,
          move.col,
          aiPlayer,
        );
        setLastMove({ ...move, player: aiPlayer });

        if (checkWin(aiBoard, move.row, move.col, aiPlayer)) {
          setWinner(aiPlayer);
          return aiBoard;
        }

        if (isBoardFull(aiBoard)) {
          setWinner(0);
          return aiBoard;
        }

        setCurrentPlayer(aiPlayer === BLACK ? WHITE : BLACK);
        return aiBoard;
      });
    }, 260);
  }

  function canPlaceInMulti() {
    if (!isSocketConnected) return false;
    if (myRole === "spectator") return false;
    if (connectedPlayers < 2) return false;

    const myStone = myRole === "black" ? BLACK : WHITE;
    return myStone === currentPlayer;
  }

  function onPointClick(row, col) {
    if (mode === "menu") return;
    if (isGameOver || aiThinking) return;
    if (board[row][col] !== EMPTY) return;

    if (isSolo) {
      if (currentPlayer !== BLACK) return;
      applyMove(row, col, currentPlayer);
      return;
    }

    if (!canPlaceInMulti()) return;
    socketRef.current?.emit("place_stone", { row, col });
  }

  function onBackToMenu() {
    setMode("menu");
    resetSoloState();
    setStatusText("");
    setMyRole("spectator");
    setConnectedPlayers(0);
  }

  return (
    <main className="app">
      <section className="panel">
        <h1>Web Omok</h1>
        <p className="mode-badge">
          {mode === "menu" ? "모드 선택" : isSolo ? "혼자하기 (AI)" : "같이하기"}
        </p>
        <p className="status">{gameStateText}</p>
        {statusText ? <p className="sub-status">{statusText}</p> : null}

        {mode === "menu" ? (
          <div className="room-config">
            <label htmlFor="room-code">룸 코드</label>
            <input
              id="room-code"
              value={roomCodeInput}
              onChange={(event) => setRoomCodeInput(event.target.value)}
              placeholder="room-1"
            />
          </div>
        ) : null}

        {isMulti ? (
          <p className="sub-status">
            룸: {activeRoomCode} / 내 역할: {myRole === "black" ? "흑" : myRole === "white" ? "백" : "관전자"}
          </p>
        ) : null}

        <div className="actions">
          {mode === "menu" ? (
            <>
              <button type="button" onClick={startSolo}>
                혼자하기
              </button>
              <button type="button" onClick={startMulti}>
                같이하기
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => resetGame(mode)}>
                새 게임
              </button>
              <button type="button" onClick={onBackToMenu}>
                모드 선택으로
              </button>
            </>
          )}
        </div>
      </section>

      <section className="board-wrap" aria-label="오목판 영역">
        <div className="board" role="grid" aria-label="15x15 오목판">
          {gridIndices.map((idx) => (
            <div
              key={`h-${idx}`}
              className="grid-line horizontal"
              style={{ "--idx": idx }}
              aria-hidden="true"
            />
          ))}
          {gridIndices.map((idx) => (
            <div
              key={`v-${idx}`}
              className="grid-line vertical"
              style={{ "--idx": idx }}
              aria-hidden="true"
            />
          ))}

          {board.map((rowCells, row) =>
            rowCells.map((cell, col) => {
              const isStarPoint = starPointSet.has(`${row},${col}`);
              const isLast =
                lastMove && lastMove.row === row && lastMove.col === col;

              return (
                <button
                  key={`${row}-${col}`}
                  type="button"
                  role="gridcell"
                  className="point"
                  onClick={() => onPointClick(row, col)}
                  style={{ "--row": row, "--col": col }}
                  aria-label={`${row + 1}행 ${col + 1}열`}
                >
                  {isStarPoint && cell === EMPTY ? <span className="star" /> : null}
                  {cell !== EMPTY ? (
                    <span className={`stone ${cell === BLACK ? "black" : "white"}`} />
                  ) : null}
                  {isLast ? <span className="last-move" /> : null}
                </button>
              );
            }),
          )}
        </div>
      </section>

      {mode !== "menu" && isGameOver ? (
        <div className="modal-overlay" role="presentation">
          <section
            className="result-modal"
            role="dialog"
            aria-modal="true"
            aria-label="게임 결과"
          >
            <h2>{getResultMessage(winner)}</h2>
            <p>{getResultDetail(mode, winner, myRole)}</p>
            <div className="modal-actions">
              <button type="button" onClick={() => resetGame(mode)}>
                새 게임
              </button>
              <button type="button" onClick={onBackToMenu}>
                모드 선택으로
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}

export default App;

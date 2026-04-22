import { useMemo, useState } from "react";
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

function getResultDetail(mode, winner) {
  if (winner === 0) return "판이 가득 차서 무승부입니다.";
  if (mode === "solo" && winner === BLACK) return "축하합니다! AI를 이겼습니다.";
  if (mode === "solo" && winner === WHITE) return "AI가 승리했습니다. 다시 도전해보세요.";
  return "게임이 종료되었습니다.";
}

function cloneBoardWithMove(board, row, col, player) {
  return board.map((line, idx) => {
    if (idx !== row) return line;
    const copied = [...line];
    copied[col] = player;
    return copied;
  });
}

function App() {
  const [mode, setMode] = useState("menu");
  const [board, setBoard] = useState(createBoard);
  const [currentPlayer, setCurrentPlayer] = useState(BLACK);
  const [winner, setWinner] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [statusText, setStatusText] = useState("");

  const gridIndices = useMemo(
    () => Array.from({ length: BOARD_SIZE }, (_, index) => index),
    [],
  );

  const isGameOver = winner !== null;
  const isSolo = mode === "solo";

  const gameStateText = useMemo(() => {
    if (mode === "menu") return "모드를 선택하세요.";
    if (isGameOver) return getResultMessage(winner);
    if (aiThinking) return "AI가 생각 중입니다...";
    return `현재 턴: ${getStoneLabel(currentPlayer)}`;
  }, [aiThinking, currentPlayer, isGameOver, mode, winner]);

  function resetGame(nextMode = mode) {
    setBoard(createBoard());
    setCurrentPlayer(BLACK);
    setWinner(null);
    setLastMove(null);
    setAiThinking(false);
    setStatusText(
      nextMode === "multi"
        ? "같이하기는 현재 로컬 2인 임시 모드로 동작합니다."
        : "",
    );
  }

  function startSolo() {
    setMode("solo");
    resetGame("solo");
  }

  function startMulti() {
    setMode("multi");
    resetGame("multi");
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

  function onPointClick(row, col) {
    if (mode === "menu") return;
    if (isGameOver || aiThinking) return;
    if (board[row][col] !== EMPTY) return;
    if (isSolo && currentPlayer !== BLACK) return;

    applyMove(row, col, currentPlayer);
  }

  function onBackToMenu() {
    setMode("menu");
    resetGame("menu");
    setStatusText("");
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
            <p>{getResultDetail(mode, winner)}</p>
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

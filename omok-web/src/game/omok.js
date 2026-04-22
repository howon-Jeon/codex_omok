export const BOARD_SIZE = 15;
export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

const DIRECTIONS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export function createBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(EMPTY));
}

export function isBoardFull(board) {
  return board.every((row) => row.every((cell) => cell !== EMPTY));
}

function isInsideBoard(row, col) {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

function countStones(board, row, col, dr, dc, player) {
  let count = 0;
  let r = row + dr;
  let c = col + dc;

  while (isInsideBoard(r, c) && board[r][c] === player) {
    count += 1;
    r += dr;
    c += dc;
  }

  return count;
}

function getLineInfo(board, row, col, dr, dc, player) {
  const forward = countStones(board, row, col, dr, dc, player);
  const backward = countStones(board, row, col, -dr, -dc, player);
  const total = forward + backward + 1;

  const forwardEndRow = row + (forward + 1) * dr;
  const forwardEndCol = col + (forward + 1) * dc;
  const backwardEndRow = row - (backward + 1) * dr;
  const backwardEndCol = col - (backward + 1) * dc;

  const openForward =
    isInsideBoard(forwardEndRow, forwardEndCol) &&
    board[forwardEndRow][forwardEndCol] === EMPTY;
  const openBackward =
    isInsideBoard(backwardEndRow, backwardEndCol) &&
    board[backwardEndRow][backwardEndCol] === EMPTY;

  return {
    total,
    openEnds: Number(openForward) + Number(openBackward),
  };
}

function patternScore(total, openEnds) {
  if (total >= 5) return 200000;
  if (total === 4 && openEnds === 2) return 30000;
  if (total === 4 && openEnds === 1) return 7000;
  if (total === 3 && openEnds === 2) return 3000;
  if (total === 3 && openEnds === 1) return 400;
  if (total === 2 && openEnds === 2) return 150;
  if (total === 2 && openEnds === 1) return 30;
  if (total === 1 && openEnds === 2) return 8;
  return 1;
}

function wouldWin(board, row, col, player) {
  return DIRECTIONS.some(([dr, dc]) => {
    const info = getLineInfo(board, row, col, dr, dc, player);
    return info.total >= 5;
  });
}

function getCandidateMoves(board) {
  const candidates = new Set();
  let hasStone = false;

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if (board[row][col] === EMPTY) continue;
      hasStone = true;

      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const nr = row + dr;
          const nc = col + dc;
          if (!isInsideBoard(nr, nc)) continue;
          if (board[nr][nc] !== EMPTY) continue;
          candidates.add(`${nr},${nc}`);
        }
      }
    }
  }

  if (!hasStone) {
    const center = Math.floor(BOARD_SIZE / 2);
    return [{ row: center, col: center }];
  }

  return Array.from(candidates).map((key) => {
    const [row, col] = key.split(",").map(Number);
    return { row, col };
  });
}

function scoreMove(board, row, col, aiPlayer, humanPlayer) {
  let attack = 0;
  let defense = 0;

  for (const [dr, dc] of DIRECTIONS) {
    const myInfo = getLineInfo(board, row, col, dr, dc, aiPlayer);
    const enemyInfo = getLineInfo(board, row, col, dr, dc, humanPlayer);
    attack += patternScore(myInfo.total, myInfo.openEnds);
    defense += patternScore(enemyInfo.total, enemyInfo.openEnds);
  }

  const center = Math.floor(BOARD_SIZE / 2);
  const centerBias = 24 - (Math.abs(row - center) + Math.abs(col - center));
  return attack + defense * 0.9 + centerBias;
}

export function checkWin(board, row, col, player) {
  return DIRECTIONS.some(([dr, dc]) => {
    const total =
      1 +
      countStones(board, row, col, dr, dc, player) +
      countStones(board, row, col, -dr, -dc, player);
    return total >= 5;
  });
}

export function getAIMove(board, aiPlayer) {
  const humanPlayer = aiPlayer === BLACK ? WHITE : BLACK;
  const candidates = getCandidateMoves(board);

  if (candidates.length === 0) return null;

  const winning = candidates.filter(({ row, col }) =>
    wouldWin(board, row, col, aiPlayer),
  );
  if (winning.length > 0) {
    return winning[Math.floor(Math.random() * winning.length)];
  }

  const blocking = candidates.filter(({ row, col }) =>
    wouldWin(board, row, col, humanPlayer),
  );
  if (blocking.length > 0) {
    return blocking[Math.floor(Math.random() * blocking.length)];
  }

  let bestMove = candidates[0];
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const move of candidates) {
    const currentScore = scoreMove(
      board,
      move.row,
      move.col,
      aiPlayer,
      humanPlayer,
    );
    if (currentScore > bestScore) {
      bestScore = currentScore;
      bestMove = move;
    }
  }

  return bestMove;
}

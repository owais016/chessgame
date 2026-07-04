const boardElement = document.getElementById('chessboard');
const statusElement = document.getElementById('status');
const resetBtn = document.getElementById('reset-btn');
const undoBtn = document.getElementById('undo-btn');
const promotionModal = document.getElementById('promotion-modal');
const gameOverModal = document.getElementById('game-over-modal');
const promoOptionsElement = document.getElementById('promo-options');
const winnerText = document.getElementById('winner-text');

const pieceMap = {
    'r': '♜', 'n': '♞', 'b': '♝', 'q': '♛', 'k': '♚', 'p': '♟',
    'R': '♖', 'N': '♘', 'B': '♗', 'Q': '♕', 'K': '♔', 'P': '♙'
};

const initialBoard = [
    ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
    ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R']
];

let board = [];
let currentPlayer = 'white';
let selectedSquare = null;
let gameOver = false;
let promotionData = null;
let kingInCheckSquare = null;

let moveHistory = [];
let castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
let enPassantTarget = null;

function initGame() {
    board = initialBoard.map(row => [...row]);
    currentPlayer = 'white';
    selectedSquare = null;
    gameOver = false;
    promotionData = null;
    kingInCheckSquare = null;
    moveHistory = [];
    castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
    enPassantTarget = null;

    promotionModal.classList.add('hidden');
    gameOverModal.classList.add('hidden');
    updateStatus(`White's Turn`);
    renderBoard();
}

function saveState() {
    moveHistory.push({
        board: board.map(row => [...row]),
        currentPlayer,
        castlingRights: { ...castlingRights },
        enPassantTarget: enPassantTarget ? { ...enPassantTarget } : null,
        kingInCheckSquare: kingInCheckSquare ? { ...kingInCheckSquare } : null
    });
}

function undoMove() {
    if (moveHistory.length === 0 || gameOver) return;
    const state = moveHistory.pop();
    board = state.board;
    currentPlayer = state.currentPlayer;
    castlingRights = state.castlingRights;
    enPassantTarget = state.enPassantTarget;
    kingInCheckSquare = state.kingInCheckSquare;
    selectedSquare = null;
    checkGameState();
    renderBoard();
}

function isPseudoLegal(fromRow, fromCol, toRow, toCol, piece, currentBoard) {
    const target = currentBoard[toRow][toCol];
    const isWhite = piece === piece.toUpperCase();
    if (target && (target === target.toUpperCase()) === isWhite) return false;

    const dr = toRow - fromRow;
    const dc = toCol - fromCol;
    const type = piece.toLowerCase();

    if (type === 'p') {
        const dir = isWhite ? -1 : 1;
        const startRow = isWhite ? 6 : 1;
        if (dc === 0 && dr === dir && !target) return true;
        if (dc === 0 && dr === 2 * dir && fromRow === startRow && !currentBoard[fromRow + dir][fromCol] && !target) return true;
        if (Math.abs(dc) === 1 && dr === dir && target) return true;
        if (enPassantTarget && toRow === enPassantTarget.row && toCol === enPassantTarget.col && Math.abs(dc) === 1 && dr === dir) return true;
        return false;
    }

    if (type === 'n') return (Math.abs(dr) === 2 && Math.abs(dc) === 1) || (Math.abs(dr) === 1 && Math.abs(dc) === 2);

    if (type === 'k') {
        if (Math.abs(dr) <= 1 && Math.abs(dc) <= 1) return true;
        if (dr === 0 && Math.abs(dc) === 2) {
            const isKingside = dc > 0;
            const rights = isWhite ? (isKingside ? castlingRights.wK : castlingRights.wQ) : (isKingside ? castlingRights.bK : castlingRights.bQ);
            if (!rights) return false;

            const step = Math.sign(dc);
            for (let c = fromCol + step; c !== (isKingside ? 7 : 0); c += step) {
                if (currentBoard[fromRow][c] !== '') return false;
            }
            return true;
        }
        return false;
    }

    if (type === 'r' || type === 'b' || type === 'q') {
        if (type === 'r' && dr !== 0 && dc !== 0) return false;
        if (type === 'b' && Math.abs(dr) !== Math.abs(dc)) return false;

        const stepR = dr === 0 ? 0 : Math.sign(dr);
        const stepC = dc === 0 ? 0 : Math.sign(dc);
        let r = fromRow + stepR, c = fromCol + stepC;

        while (r !== toRow || c !== toCol) {
            if (currentBoard[r][c] !== '') return false;
            r += stepR; c += stepC;
        }
        return true;
    }
    return false;
}

function isSquareAttacked(row, col, isWhiteKing, checkBoard) {
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const piece = checkBoard[r][c];
            if (piece && (piece === piece.toUpperCase()) !== isWhiteKing) {
                if (piece.toLowerCase() === 'k') {
                    if (Math.abs(r - row) <= 1 && Math.abs(c - col) <= 1) return true;
                } else if (isPseudoLegal(r, c, row, col, piece, checkBoard)) {
                    return true;
                }
            }
        }
    }
    return false;
}

function isKingInCheck(color, checkBoard) {
    const isWhite = color === 'white';
    const kingPiece = isWhite ? 'K' : 'k';
    let kingR = -1, kingC = -1;

    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            if (checkBoard[r][c] === kingPiece) { kingR = r; kingC = c; break; }
        }
    }
    return isSquareAttacked(kingR, kingC, isWhite, checkBoard);
}

function isValidMove(fromRow, fromCol, toRow, toCol, piece) {
    if (!isPseudoLegal(fromRow, fromCol, toRow, toCol, piece, board)) return false;

    const isWhite = piece === piece.toUpperCase();

    if (piece.toLowerCase() === 'k' && Math.abs(toCol - fromCol) === 2) {
        if (isKingInCheck(isWhite ? 'white' : 'black', board)) return false;
        const step = Math.sign(toCol - fromCol);
        if (isSquareAttacked(fromRow, fromCol + step, isWhite, board)) return false;
    }

    const tempBoard = board.map(row => [...row]);
    tempBoard[toRow][toCol] = piece;
    tempBoard[fromRow][fromCol] = '';

    if (piece.toLowerCase() === 'p' && toCol !== fromCol && board[toRow][toCol] === '') {
        tempBoard[fromRow][toCol] = '';
    }

    return !isKingInCheck(isWhite ? 'white' : 'black', tempBoard);
}

function checkGameState() {
    let hasLegalMoves = false;
    const isWhite = currentPlayer === 'white';
    kingInCheckSquare = null;

    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const piece = board[r][c];
            if (piece && (piece === piece.toUpperCase()) === isWhite) {
                for (let tr = 0; tr < 8; tr++) {
                    for (let tc = 0; tc < 8; tc++) {
                        if (isValidMove(r, c, tr, tc, piece)) {
                            hasLegalMoves = true; break;
                        }
                    }
                    if (hasLegalMoves) break;
                }
            }
            if (hasLegalMoves) break;
        }
    }

    const inCheck = isKingInCheck(currentPlayer, board);
    if (inCheck) {
        const k = isWhite ? 'K' : 'k';
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (board[r][c] === k) kingInCheckSquare = { r, c };
            }
        }
    }

    if (!hasLegalMoves) {
        gameOver = true;
        gameOverModal.classList.remove('hidden');
        if (inCheck) {
            const winner = currentPlayer === 'white' ? 'Black' : 'White';
            winnerText.textContent = `${winner} Wins by Checkmate!`;
            updateStatus(`Checkmate!`, true);
        } else {
            winnerText.textContent = "It's a Draw! (Stalemate)";
            updateStatus(`Stalemate`, true);
        }
    } else if (inCheck) {
        updateStatus(`${capitalize(currentPlayer)} is in CHECK!`, false, true);
    } else {
        updateStatus(`${capitalize(currentPlayer)}'s Turn`);
    }
}

function handleSquareClick(row, col) {
    if (gameOver || promotionData) return;

    const clickedPiece = board[row][col];
    const isWhite = clickedPiece && clickedPiece === clickedPiece.toUpperCase();

    if (!selectedSquare && clickedPiece && ((currentPlayer === 'white' && isWhite) || (currentPlayer === 'black' && !isWhite))) {
        selectedSquare = { row, col, piece: clickedPiece };
        renderBoard();
    }
    else if (selectedSquare) {
        if (clickedPiece && ((currentPlayer === 'white' && isWhite) || (currentPlayer === 'black' && !isWhite))) {
            selectedSquare = { row, col, piece: clickedPiece };
            renderBoard();
            return;
        }

        if (isValidMove(selectedSquare.row, selectedSquare.col, row, col, selectedSquare.piece)) {
            saveState();

            const p = selectedSquare.piece;
            let nextEnPassantTarget = null;

            board[row][col] = p;
            board[selectedSquare.row][selectedSquare.col] = '';

            // Handle Castling Execution
            if (p.toLowerCase() === 'k' && Math.abs(col - selectedSquare.col) === 2) {
                const isKingside = col > selectedSquare.col;
                const rookOldCol = isKingside ? 7 : 0;
                const rookNewCol = isKingside ? col - 1 : col + 1;
                board[row][rookNewCol] = board[row][rookOldCol];
                board[row][rookOldCol] = '';
            }

            // Handle En Passant Capture
            if (p.toLowerCase() === 'p' && col !== selectedSquare.col && clickedPiece === '') {
                board[selectedSquare.row][col] = '';
            }

            // Set En Passant Target for next turn
            if (p.toLowerCase() === 'p' && Math.abs(row - selectedSquare.row) === 2) {
                nextEnPassantTarget = { row: (row + selectedSquare.row) / 2, col: col };
            }

            // Update Castling Rights
            if (p === 'K') { castlingRights.wK = false; castlingRights.wQ = false; }
            if (p === 'k') { castlingRights.bK = false; castlingRights.bQ = false; }
            if (p === 'R' && selectedSquare.col === 0) castlingRights.wQ = false;
            if (p === 'R' && selectedSquare.col === 7) castlingRights.wK = false;
            if (p === 'r' && selectedSquare.col === 0) castlingRights.bQ = false;
            if (p === 'r' && selectedSquare.col === 7) castlingRights.bK = false;

            enPassantTarget = nextEnPassantTarget;

            // Handle Promotion
            if (p.toLowerCase() === 'p' && (row === 0 || row === 7)) {
                promotionData = { row, col };
                showPromotionModal();
                selectedSquare = null;
                renderBoard();
                return;
            }

            finishTurn();
        } else {
            triggerErrorAnimation(row, col);
            selectedSquare = null;
            setTimeout(renderBoard, 400);
        }
    }
}

function triggerErrorAnimation(row, col) {
    const squares = document.querySelectorAll('.square');
    const index = row * 8 + col;
    if (squares[index]) squares[index].classList.add('error-shake');
}

function finishTurn() {
    currentPlayer = currentPlayer === 'white' ? 'black' : 'white';
    selectedSquare = null;
    checkGameState();
    renderBoard();
}

function showPromotionModal() {
    promoOptionsElement.innerHTML = '';
    const pieces = currentPlayer === 'white' ? ['Q', 'R', 'B', 'N'] : ['q', 'r', 'b', 'n'];
    pieces.forEach(p => {
        const btn = document.createElement('div');
        btn.className = 'promo-btn';
        btn.textContent = pieceMap[p];
        btn.onclick = () => {
            board[promotionData.row][promotionData.col] = p;
            promotionModal.classList.add('hidden');
            promotionData = null;
            finishTurn();
        };
        promoOptionsElement.appendChild(btn);
    });
    promotionModal.classList.remove('hidden');
}

function renderBoard() {
    boardElement.innerHTML = '';
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const square = document.createElement('div');
            square.className = `square ${(r + c) % 2 === 0 ? 'light' : 'dark'}`;

            if (selectedSquare?.row === r && selectedSquare?.col === c) square.classList.add('selected');
            if (kingInCheckSquare?.r === r && kingInCheckSquare?.c === c) square.classList.add('in-check');

            square.textContent = pieceMap[board[r][c]] || '';

            // Mouse/Touch click logic binded here
            square.addEventListener('pointerdown', (e) => {
                e.preventDefault(); // Prevents touch drag bugs on phones
                handleSquareClick(r, c);
            });

            boardElement.appendChild(square);
        }
    }
}

function updateStatus(message, isGameOver = false, isCheck = false) {
    statusElement.textContent = message;
    statusElement.style.color = isGameOver ? '#e74c3c' : (isCheck ? '#f1c40f' : (currentPlayer === 'white' ? '#ecf0f1' : '#bdc3c7'));
}

function capitalize(str) { return str.charAt(0).toUpperCase() + str.slice(1); }

resetBtn.onclick = initGame;
undoBtn.onclick = undoMove;
document.getElementById('new-game-btn').onclick = initGame;
document.getElementById('quit-btn').onclick = () => {
    document.getElementById('main-game').classList.add('hidden');
    document.getElementById('quit-screen').classList.remove('hidden');
};

initGame();
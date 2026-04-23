let tiles;
let current = 0;
let row = 0
let end_row = 6
let errorMessage;


document.addEventListener("DOMContentLoaded", () => {
    createTiles();
    targetWord = setWord();
    const input = document.querySelector(".clue-input")
    const sendBtn = document.querySelector(".send-btn")
    errorMessage = document.querySelector(".clue-error")

    

    input.addEventListener("input", (e) => {
        input.value = input.value.replace(/[^a-zA-Z]/g, "");
    });

    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            handleSubmit(input, targetWord)
        }
    });

    sendBtn.addEventListener("click", () => {
        handleSubmit(input, targetWord)
    });
})

function setWord() {
    let targetWord = "Flank"
    document.querySelector(".word-of-the-day").innerHTML = `<p>Today's word: <em class="target-word">${targetWord}</em><p>`;
    return targetWord
}

function populateRow(guess, targetWord) {
    guess = guess.toUpperCase();
    targetWord = targetWord.toUpperCase()

    const counts = {}
    const status = Array(5).fill("absent");

    for (const ch of targetWord) {
        counts[ch] = (counts[ch] || 0) + 1;
    }

    for (let i = 0; i < 5; i++) {
        if (guess[i] === targetWord[i]) {
        status[i] = "correct";
        counts[guess[i]]--;
        }
    }
    for (let i = 0; i < 5; i++) {
        if (status[i] === "correct") continue;
        if (counts[guess[i]] > 0) {
            status[i] = "present";
            counts[guess[i]]--;
        }
    }

    const start = row * 5;
    for (let i = 0; i < 5; i++) {
        const tile = tiles[start + i];
        tile.textContent = guess[i] || "";
        tile.classList.remove("correct", "present", "absent");
        tile.classList.add(status[i]);
    }
}

function handleSubmit(input, targetWord) {
    if (checkWordVailidity(input.value)) {
        guess = sendToClaude(input.value)
        populateRow(guess, targetWord)
        input.value = ""
        row += 1
        if (guess.toUpperCase() === targetWord.toUpperCase()) {
            handleWin()
        } else if (row === end_row) {
            handleLoss()
        }
    }
}

function handleWin() {
    showGameStatus("win", "You Win!", `Claude guessed "${targetWord}"`);
}

function handleLoss() {
    showGameStatus("lose", "You Lose", `Claude didn't guess "${targetWord}"`);
}

function showGameStatus(result, title, message) {
    const clueBox = document.querySelector(".clue-box");
    clueBox.classList.remove("clue-box");
    clueBox.classList.add("game-status", result);
    clueBox.innerHTML = `<h2>${title}</h2><p>${message}</p>`;
    cleanError();
}


function createTiles() {
    const board = document.getElementsByClassName("game-tiles")[0];
    for (let i = 0; i < 30; i++) {
        const tile = document.createElement("div");
        tile.classList.add("tile");
        board.append(tile);
    }
    tiles = document.querySelectorAll(".tile");
}

function checkWordVailidity(clue) {
    // will have to wire this up with the backend to a word API
    if (clue === "") {
        showError("Please enter a clue")
        return false
    }

    if (!isWord(clue)) {
        // if API has more verbose error logging will include error here
        showError("This is not a word")
        return false
    }

    cleanError()
    return true
}

function sendToClaude(clue) {
    // will have to wire this up with the backend to claude/openAI API
    return "CRANK"
}

function isWord() {
    // will have to wire this up to some kind of API to verify if its an english word
    return true
}


// Apart of 3.3.3 - Error Suggestion
function showError(message) {
    errorMessage.textContent = message
}

function cleanError() {
    errorMessage.textContent = ""
}

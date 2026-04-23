let tiles;
let row = 0
let end_row = 6
let errorMessage;
let guessAnnouncement;


document.addEventListener("DOMContentLoaded", () => {
    createTiles();
    const input = document.querySelector(".clue-input")
    const sendBtn = document.querySelector(".send-btn")
    errorMessage = document.querySelector(".clue-error")
    guessAnnouncement = document.querySelector("#guess-announcement")
    const targetWord = setWord();

    

    input.addEventListener("input", () => {
        input.value = input.value.replace(/[^a-zA-Z]/g, "");
        if (input.getAttribute("aria-invalid") === "true" && input.value !== "") {
            cleanError()
        }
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
    document.querySelector(".word-of-the-day").innerHTML = `Today's word: <em class="target-word">${targetWord}</em>`;
    document.querySelector(".clue-input").setAttribute(
        "aria-label",
        `Today's word is ${targetWord}. Enter one English word as a clue to help Claude guess this word. Press Enter or use the Submit clue button.`
    );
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
    const statusLabels = {
        correct: "correct position",
        present: "in the word but wrong position",
        absent: "not in the word"
    }

    for (let i = 0; i < 5; i++) {
        const tile = tiles[start + i];
        tile.textContent = guess[i] || "";
        tile.classList.remove("correct", "present", "absent");
        tile.classList.add(status[i]);
    }

    announceGuess(guess, status, statusLabels, targetWord);
}

function announceGuess(guess, status, statusLabels, targetWord) {
    const letterAnnouncements = status
        .map((state, index) => `${guess[index]} ${statusLabels[state]}`)
        .join(". ");

    const turnsLeft = end_row - (row + 1);
    let nextStepAnnouncement = "No turns left.";

    if (guess.toUpperCase() === targetWord.toUpperCase()) {
        nextStepAnnouncement = "Claude guessed the word.";
    } else if (turnsLeft > 0) {
        nextStepAnnouncement = `Enter another clue. You have ${turnsLeft} ${turnsLeft === 1 ? "turn" : "turns"} left.`;
    }

    guessAnnouncement.textContent = `Claude's guess ${row + 1}: ${guess}. ${letterAnnouncements}. ${nextStepAnnouncement}`;
}

function handleSubmit(input, targetWord) {
    if (checkWordVailidity(input.value)) {
        const guess = sendToClaude(input.value)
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
    showGameStatus("win", "You Win!", `Claude guessed "${targetWord}". Come back tomorrow to play again.`);
}

function handleLoss() {
    showGameStatus("lose", "You Lose", `Claude didn't guess "${targetWord}". Come back tomorrow to play again.`);
}

function showGameStatus(result, title, message) {
    const clueBox = document.querySelector(".clue-box");
    clueBox.classList.remove("clue-box");
    clueBox.classList.add("game-status", result);
    clueBox.setAttribute("role", "status");
    clueBox.setAttribute("aria-live", "polite");
    clueBox.setAttribute("aria-label", title);
    clueBox.setAttribute("tabindex", "-1");
    clueBox.innerHTML = `<h2>${title}</h2><p>${message}</p>`;
    cleanError();
    clueBox.focus();
}


function createTiles() {
    const board = document.getElementsByClassName("game-tiles")[0];
    for (let rowIndex = 0; rowIndex < end_row; rowIndex++) {
        const tileRow = document.createElement("div");
        tileRow.classList.add("tile-row");

        for (let columnIndex = 0; columnIndex < 5; columnIndex++) {
            const tile = document.createElement("div");
            tile.classList.add("tile");
            tileRow.append(tile);
        }

        board.append(tileRow);
    }
    tiles = document.querySelectorAll(".tile");
}

function checkWordVailidity(clue) {
    // will have to wire this up with the backend to a word API
    if (clue === "") {
        showError("Enter one clue word before sending.")
        return false
    }

    if (!isWord(clue)) {
        // if API has more verbose error logging will include error here
        showError("Use one English word with letters only.")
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
    const input = document.querySelector(".clue-input");
    if (input) {
        input.setAttribute("aria-invalid", "true")
    }
}

function cleanError() {
    errorMessage.textContent = ""
    const input = document.querySelector(".clue-input");
    if (input) {
        input.setAttribute("aria-invalid", "false")
    }
}

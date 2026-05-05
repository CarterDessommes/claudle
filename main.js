// Game state
let tiles;
let row = 0
let end_row = 6
let errorMessage;
let guessAnnouncement;
let targetWord;
let clueInput;

// App startup
document.addEventListener("DOMContentLoaded", initializeGame);

const SUPABASE_URL = "https://rnkdkgbamuonabyaysog.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_BK0y-hZCmhmfo9XCOQ9GLA_97w8XTrS";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function initializeGame() {
    createTiles();

    clueInput = document.querySelector(".clue-input")
    const sendBtn = document.querySelector(".send-btn")
    errorMessage = document.querySelector(".clue-error")
    guessAnnouncement = document.querySelector("#guess-announcement")
    setWordOfTheDay().then(word => {
        targetWord = word;

        bindClueInputEvents(clueInput);
        bindSubmitButton(sendBtn);
    });
}


// Event wiring
function bindClueInputEvents(input) {
    input.addEventListener("input", handleClueInputChange);
    input.addEventListener("keydown", handleClueInputKeydown);
}

function bindSubmitButton(sendBtn) {
    sendBtn.addEventListener("click", handleSendButtonClick);
}

function handleClueInputChange(event) {
    const input = event.currentTarget;
    input.value = input.value.replace(/[^a-zA-Z]/g, "");

    if (input.getAttribute("aria-invalid") === "true" && input.value !== "") {
        cleanError()
    }
}

function handleClueInputKeydown(event) {
    if (event.key === "Enter") {
        handleSubmit(event.currentTarget, targetWord)
    }
}

function handleSendButtonClick() {
    handleSubmit(clueInput, targetWord)
}

// Word setup
function setWordOfTheDay() {
    return getRandomWordOfTheDay()
        .then(wordOfTheDay => {
            wordOfTheDay = capitalizeFirstLetter(wordOfTheDay);

            document.querySelector(".word-of-the-day").innerHTML = `Today's word: <em class="target-word">${wordOfTheDay}</em>`;
            clueInput.setAttribute(
                "aria-label",
                `Today's word is ${wordOfTheDay}. Enter one English word as a clue to help Claude guess this word. Press Enter or use the Submit clue button.`
            );

            return wordOfTheDay;
        })
        .catch(error => {
            console.log(error + "failed to set word")
            return "";
        });
}

function capitalizeFirstLetter(word) {
    if (word === "") {
        return "";
    }

    return word[0].toUpperCase() + word.slice(1).toLowerCase();
}

// Turn handling
function handleSubmit(input, targetWord) {
    if (!checkWordValidity(input.value)) {
        return
    }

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


function getRandomWordOfTheDay() {
    return db
        .from("words")
        .select("word", { count: "exact", head: true })
        .eq("can_be_word_of_day", true)
        .then(data => {
            if (data.error) {
                console.log(data.error.message);
                return "";
            }

            if (data.count === null || data.count === 0) {
                console.log("No word of the day options were found.");
                return "";
            }

            const randomIndex = Math.floor(Math.random() * data.count);

            return db
                .from("words")
                .select("word")
                .eq("can_be_word_of_day", true)
                .order("word")
                .range(randomIndex, randomIndex)
                .single();
        })
        .then(data => {
            if (data === "") {
                return "";
            }

            if (data.error) {
                console.log(data.error.message);
                return "";
            }

            if (!data.data) {
                console.log("No word was returned.");
                return "";
            }

            return data.data.word;
        })
        .catch(error => {
            console.log(error.message);
            return "";
        });
}


function handleWin() {
    showGameStatus("win", "You Win!", `Claude guessed "${targetWord}". Come back tomorrow to play again.`);
}

function handleLoss() {
    showGameStatus("lose", "You Lose", `Claude didn't guess "${targetWord}". Come back tomorrow to play again.`);
}

// Board rendering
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
        if (status[i] === "correct") {
            continue;
        }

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

    announceGuess(guess, status, targetWord);
}

// Screen reader announcements
function announceGuess(guess, status, targetWord) {
    const statusLabels = {
        correct: "correct position",
        present: "in the word but wrong position",
        absent: "not in the word"
    }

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

// Validation and 
function checkWordValidity(clue) {
    // Will connect to a word API later.
    if (clue === "") {
        showError("Enter one clue word before sending.")
        return false
    }

    if (!isWord(clue)) {
        showError("Use one English word with letters only.")
        return false
    }

    cleanError()
    return true
}

function isWord() {
    // Will verify against an English-word source later.
    return true
}

// Claudes response
function sendToClaude(clue) {
    // Will connect to a model API later.
    return "CRANK"
}


// Error messaging
function showError(message) {
    errorMessage.textContent = message

    if (clueInput) {
        clueInput.setAttribute("aria-invalid", "true")
    }
}

function cleanError() {
    errorMessage.textContent = ""

    if (clueInput) {
        clueInput.setAttribute("aria-invalid", "false")
    }
}

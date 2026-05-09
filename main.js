const SUPABASE_URL = "https://rnkdkgbamuonabyaysog.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJua2RrZ2JhbXVvbmFieWF5c29nIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4NjA0MTIsImV4cCI6MjA5MzQzNjQxMn0.eC_Xj8wmSAcQnHNsjNE7nmj9pKBzI0sMiVOffvfV3M8";

const WORD_LENGTH = 5;
const MAX_TURNS = 6;
const TILE_REVEAL_DURATION_MS = 600;
const TILE_REVEAL_STAGGER_MS = 180;
const DAILY_WORD_START_DATE = new Date(2026, 0, 1).getTime();
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let tiles = [];
let currentRow = 0;
let targetWord = "";
let waitingForAi = false;
let clueHistory = [];
let guessHistory = [];
let thoughtHistory = [];
let elements = {};

document.addEventListener("DOMContentLoaded", initializeGame);

function initializeGame() {
    elements = {
        board: document.querySelector(".game-tiles"),
        clueBox: document.querySelector(".clue-box"),
        clueInput: document.querySelector(".clue-input"),
        errorMessage: document.querySelector(".clue-error"),
        guessAnnouncement: document.querySelector("#guess-announcement"),
        skipLink: document.querySelector(".skip-link"),
        wordOfDay: document.querySelector(".word-of-the-day"),
        sendButton: document.querySelector(".send-btn"),
    };

    createTiles();
    loadWordOfTheDay()
        .then(word => {
            targetWord = word;
            elements.clueInput.addEventListener("input", handleClueInputChange);
            elements.clueInput.addEventListener("keydown", handleClueInputKeydown);
            elements.sendButton.addEventListener("click", handleSendButtonClick);
            setGameReady();
        });
}

function setGameReady() {
    elements.clueInput.disabled = false;
    elements.sendButton.disabled = false;
    elements.sendButton.setAttribute("aria-disabled", "false");
    document.body.classList.remove("app-loading");
    document.body.classList.add("app-ready");
}

function handleClueInputChange(event) {
    const input = event.currentTarget;
    input.value = input.value.replace(/[^a-zA-Z]/g, "");

    if (input.getAttribute("aria-invalid") === "true" && input.value !== "") {
        clearError();
    }
}

function handleClueInputKeydown(event) {
    if (event.key === "Enter") {
        handleSubmit();
    }
}

function handleSendButtonClick() {
    handleSubmit();
}

function loadWordOfTheDay() {
    return getWordOfTheDay()
        .then(word => {
            const formattedWord = formatWord(word);

            elements.wordOfDay.replaceChildren(
                "Today's word: ",
                createElement("em", "target-word", formattedWord),
            );
            elements.clueInput.setAttribute(
                "aria-label",
                `Today's word is ${formattedWord}. Enter one English word as a clue to help Claude guess this word.`,
            );

            return formattedWord;
        });
}

function formatWord(word) {
    const cleanWord = String(word || "").trim();
    return cleanWord ? cleanWord[0].toUpperCase() + cleanWord.slice(1).toLowerCase() : "";
}

function handleSubmit() {
    if (waitingForAi) {
        return;
    }

    setWaitingForAi(true);

    const clue = elements.clueInput.value.trim().toLowerCase();

    checkClue(clue)
        .then(isValidClue => {
            if (!isValidClue) {
                setWaitingForAi(false);
                return null;
            }

            const cluesForTurn = clueHistory.concat(clue);

            return getAiGuess(cluesForTurn, guessHistory)
                .then(aiResult => handleAiResult(aiResult, clue, cluesForTurn));
        })
        .catch(error => {
            console.log(error.message);
            showError("Something went wrong. Please try again.");
            setWaitingForAi(false);
        });
}

function handleAiResult(aiResult, clue, cluesForTurn) {
    if (!aiResult.guess) {
        showError(aiResult.error || "Claude could not make a guess. Please try again.");
        setWaitingForAi(false);
        return null;
    }

    elements.clueInput.value = "";
    clueHistory = cluesForTurn;
    guessHistory = guessHistory.concat(aiResult.guess);
    thoughtHistory = thoughtHistory.concat({
        clue,
        guess: aiResult.guess,
        reasoning: aiResult.reasoning || "Claude did not share reasoning for this guess.",
    });

    return populateRow(aiResult.guess, targetWord)
        .then(() => {
            currentRow += 1;

            if (aiResult.guess.toUpperCase() === targetWord.toUpperCase()) {
                showGameStatus("win", "You Win!", `Claude guessed "${targetWord}". Come back tomorrow to play again.`);
            } else if (currentRow === MAX_TURNS) {
                showGameStatus("lose", "You Lose", `Claude didn't guess "${targetWord}". Come back tomorrow to play again.`);
            } else {
                setWaitingForAi(false);
            }
        });
}

function setWaitingForAi(waiting) {
    waitingForAi = waiting;
    elements.clueInput.disabled = waiting;
    elements.sendButton.disabled = waiting;
    elements.sendButton.classList.toggle("is-waiting", waiting);
    elements.sendButton.setAttribute("aria-busy", String(waiting));
    elements.sendButton.setAttribute("aria-disabled", String(waiting));
    elements.sendButton.setAttribute("aria-label", waiting ? "Waiting for Claude response" : "Submit clue");

    if (waiting) {
        announceToScreenReader("Guess processing.");
    }
}

function getWordOfTheDay() {
    return db
        .from("words")
        .select("word", { count: "exact", head: true })
        .eq("can_be_word_of_day", true)
        .then(countResult => {
            if (countResult.error || !countResult.count) {
                console.log(countResult.error || "No word of the day options were found.");
                return "";
            }

            const dailyWordIndex = getDailyWordIndex(countResult.count);

            return db
                .from("words")
                .select("word")
                .eq("can_be_word_of_day", true)
                .order("word")
                .range(dailyWordIndex, dailyWordIndex)
                .single();
        })
        .then(wordResult => {
            if (wordResult === "") {
                return "";
            }

            if (wordResult.error || !wordResult.data) {
                console.log(wordResult.error || "No word was returned.");
                return "";
            }

            return wordResult.data.word;
        })
        .catch(error => {
            console.log(error.message);
            return "";
        });
}

function getDailyWordIndex(wordCount) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const daysSinceStart = Math.floor((today - DAILY_WORD_START_DATE) / MS_PER_DAY);

    return hashDailyWordSeed(daysSinceStart) % wordCount;
}

function hashDailyWordSeed(daysSinceStart) {
    let hash = daysSinceStart ^ 0x9e3779b9;
    hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
    hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);

    return (hash ^ (hash >>> 16)) >>> 0;
}

function createTiles() {
    const fragment = document.createDocumentFragment();

    for (let rowIndex = 0; rowIndex < MAX_TURNS; rowIndex += 1) {
        const row = createElement("div", "tile-row");

        for (let columnIndex = 0; columnIndex < WORD_LENGTH; columnIndex += 1) {
            row.append(createElement("div", "tile"));
        }

        fragment.append(row);
    }

    elements.board.append(fragment);
    tiles = Array.from(document.querySelectorAll(".tile"));
}

function populateRow(guess, answer) {
    const normalizedGuess = guess.toUpperCase();
    const statuses = scoreGuess(normalizedGuess, answer.toUpperCase());
    const start = currentRow * WORD_LENGTH;
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    for (let index = 0; index < WORD_LENGTH; index += 1) {
        const tile = tiles[start + index];
        tile.classList.remove("correct", "present", "absent", "revealing");
        tile.style.animationDelay = "";
        tile.textContent = "";

        if (prefersReducedMotion) {
            tile.textContent = normalizedGuess[index] || "";
            tile.classList.add(statuses[index]);
            continue;
        }

        window.setTimeout(() => {
            tile.classList.add(statuses[index], "revealing");

            window.setTimeout(() => {
                tile.textContent = normalizedGuess[index] || "";
            }, TILE_REVEAL_DURATION_MS / 2);
        }, index * TILE_REVEAL_STAGGER_MS);
    }

    announceGuess(normalizedGuess, statuses, answer);
    return waitForTileReveal();
}

function scoreGuess(guess, answer) {
    const letterCounts = {};
    const statuses = Array(WORD_LENGTH).fill("absent");

    for (const letter of answer) {
        letterCounts[letter] = (letterCounts[letter] || 0) + 1;
    }

    for (let index = 0; index < WORD_LENGTH; index += 1) {
        if (guess[index] === answer[index]) {
            statuses[index] = "correct";
            letterCounts[guess[index]] -= 1;
        }
    }

    for (let index = 0; index < WORD_LENGTH; index += 1) {
        if (statuses[index] !== "correct" && letterCounts[guess[index]] > 0) {
            statuses[index] = "present";
            letterCounts[guess[index]] -= 1;
        }
    }

    return statuses;
}

function waitForTileReveal() {
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
        return Promise.resolve();
    }

    return new Promise(resolve => {
        const revealTime = TILE_REVEAL_DURATION_MS + TILE_REVEAL_STAGGER_MS * (WORD_LENGTH - 1);
        window.setTimeout(resolve, revealTime);
    });
}

function announceGuess(guess, statuses, answer) {
    const statusLabels = {
        correct: "correct position",
        present: "in the word but wrong position",
        absent: "not in the word",
    };
    const letters = statuses
        .map((status, index) => `${guess[index]} ${statusLabels[status]}`)
        .join(". ");
    const turnsLeft = MAX_TURNS - currentRow - 1;
    let nextStep = "No turns left.";

    if (guess.toUpperCase() === answer.toUpperCase()) {
        nextStep = "Claude guessed the word.";
    } else if (turnsLeft > 0) {
        nextStep = `Enter another clue. You have ${turnsLeft} ${turnsLeft === 1 ? "turn" : "turns"} left.`;
    }

    announceToScreenReader(`Claude's guess ${currentRow + 1}: ${guess}. ${letters}. ${nextStep}`);
}

function announceToScreenReader(message) {
    elements.guessAnnouncement.textContent = "";
    window.setTimeout(() => {
        elements.guessAnnouncement.textContent = message;
    }, 0);
}

function showGameStatus(result, title, message) {
    const status = elements.clueBox;

    status.className = `game-status ${result}`;
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("aria-label", title);
    status.setAttribute("tabindex", "-1");
    status.replaceChildren(
        createElement("h2", "", title),
        createElement("p", "", message),
        createStatusActions(),
    );

    clearError();
    status.focus();
}

function createStatusActions() {
    const actions = createElement("div", "game-status-actions");
    const thoughtsButton = createElement("button", "thoughts-btn", "See Claude's thoughts");
    const playAgainButton = createElement("button", "play-again-btn", "Play again");

    thoughtsButton.type = "button";
    playAgainButton.type = "button";
    thoughtsButton.addEventListener("click", showClaudeThoughts);
    playAgainButton.addEventListener("click", handlePlayAgain);
    actions.append(thoughtsButton, playAgainButton);

    return actions;
}

function handlePlayAgain() {
    window.location.reload();
}

function showClaudeThoughts() {
    const boardPlayArea = document.querySelector(".board-play-area");

    boardPlayArea?.remove();
    document.querySelector(".game-board").classList.add("thoughts-mode");

    elements.clueBox.className = "thoughts-view";
    elements.clueBox.id = "claude-thoughts";
    elements.clueBox.removeAttribute("role");
    elements.clueBox.removeAttribute("aria-live");
    elements.clueBox.removeAttribute("aria-label");
    elements.clueBox.setAttribute("tabindex", "-1");
    elements.skipLink.href = "#claude-thoughts";
    elements.skipLink.textContent = "Skip to main";
    elements.clueBox.replaceChildren(
        createElement("h3", "", "Claude's thoughts"),
        createThoughtList(),
        createPlayAgainButton("thoughts-play-again-btn"),
    );
}

function createThoughtList() {
    const content = createElement("div", "thoughts-view-content");

    if (thoughtHistory.length === 0) {
        content.append(createElement("p", "", "Claude did not share any reasoning this game."));
        return content;
    }

    for (const [index, thought] of thoughtHistory.entries()) {
        const entry = createElement("article", "thought-entry");
        const summary = createElement("p");
        const details = createElement("p", "", thought.reasoning);
        const strong = createElement("strong");
        const summaryId = `thought-summary-${index + 1}`;
        const detailsId = `thought-details-${index + 1}`;

        entry.setAttribute("tabindex", "0");
        entry.setAttribute("aria-labelledby", summaryId);
        entry.setAttribute("aria-describedby", detailsId);
        summary.id = summaryId;
        details.id = detailsId;
        strong.append(
            "You said ",
            createElement("em", "", thought.clue),
            ", Claude guessed ",
            createElement("em", "", thought.guess),
            ".",
        );
        summary.append(strong);
        entry.append(summary, details);
        content.append(entry);
    }

    return content;
}

function createPlayAgainButton(extraClass) {
    const button = createElement("button", `play-again-btn ${extraClass}`, "Play again");
    button.type = "button";
    button.addEventListener("click", handlePlayAgain);

    return button;
}

function checkClue(clue) {
    if (!clue) {
        showError("Enter one clue word before sending.");
        return Promise.resolve(false);
    }

    if (!/^[a-z]+$/.test(clue)) {
        showError("Use one English word with letters only.");
        return Promise.resolve(false);
    }

    if (clueIncludesAnswer(clue)) {
        showError("Your clue cannot contain the word of the day.");
        return Promise.resolve(false);
    }

    return isEnglishWord(clue)
        .then(valid => {
            if (valid === null) {
                return false;
            }

            if (!valid) {
                showError("Use a valid English word as your clue.");
                return false;
            }

            clearError();
            return true;
        });
}

function clueIncludesAnswer(clue) {
    const normalizedAnswer = targetWord.trim().toLowerCase();
    return normalizedAnswer !== "" && clue.includes(normalizedAnswer);
}

function isEnglishWord(clue) {
    return db.functions.invoke("validate-clue", {
        body: { clue },
    })
        .then(result => {
            if (result.error) {
                console.log(result.error.message);
                throw new Error("Clue validation failed.");
            }

            return Boolean(result.data && result.data.valid);
        })
        .catch(error => {
            console.log(error.message);
            showError("Could not validate that clue right now. Please try again.");
            return null;
        });
}

function getAiGuess(clues, previousGuesses) {
    return db.functions.invoke("get-ai-guess", {
        body: { clues, previousGuesses },
    })
        .then(result => {
            if (result.error) {
                return {
                    guess: "",
                    reasoning: "",
                    error: "Claude could not respond right now. Try another clue.",
                };
            }

            const guess = normalizeAiGuess(result.data && result.data.guess);
            const reasoning = normalizeClaudeReasoning(result.data && result.data.reasoning);

            if (!guess || previousGuesses.includes(guess)) {
                console.log(result.data);
                return {
                    guess: "",
                    reasoning,
                    error: "Claude did not return a valid guess. Please try again.",
                };
            }

            if (reasoning) {
                console.log(reasoning);
            }

            return { guess, reasoning };
        })
        .catch(error => {
            console.log(error.message);
            return {
                guess: "",
                reasoning: "",
                error: "Claude could not respond right now. Try again.",
            };
        });
}

function normalizeAiGuess(guess) {
    const normalizedGuess = String(guess || "").trim().toLowerCase();
    return /^[a-z]{5}$/.test(normalizedGuess) ? normalizedGuess : "";
}

function normalizeClaudeReasoning(reasoning) {
    const cleanedReasoning = String(reasoning || "").trim();
    return cleanedReasoning.charAt(0).toUpperCase() + cleanedReasoning.slice(1);
}

function showError(message) {
    elements.errorMessage.textContent = message;
    elements.clueInput.setAttribute("aria-invalid", "true");
}

function clearError() {
    elements.errorMessage.textContent = "";
    elements.clueInput.setAttribute("aria-invalid", "false");
}

function createElement(tagName, className = "", text = "") {
    const element = document.createElement(tagName);

    if (className) {
        element.className = className;
    }

    if (text) {
        element.textContent = text;
    }

    return element;
}

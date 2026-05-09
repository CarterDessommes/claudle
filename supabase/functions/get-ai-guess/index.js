const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Content-Type": "application/json",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const MAX_AI_GUESS_ATTEMPTS = 5;

function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: CORS_HEADERS,
    });
}

function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}

function isValidWord(guess) {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !/^[a-z]{5}$/.test(guess)) {
        return Promise.resolve(false);
    }

    return fetch(`${SUPABASE_URL}/rest/v1/words?word=eq.${guess}&select=word`, {
        headers: {
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
        },
    })
        .then(response => {
            if (!response.ok) {
                console.log("Could not validate AI guess.");
                return false;
            }

            return response.json();
        })
        .then(data => Array.isArray(data) && data.length === 1)
        .catch(error => {
            console.log(errorMessage(error));
            return false;
        });
}

function getOpenAiOutputText(data) {
    if (typeof data.output_text === "string") {
        return data.output_text;
    }

    const output = Array.isArray(data.output) ? data.output : [];

    for (const item of output) {
        if (!item || typeof item !== "object" || !("content" in item) || !Array.isArray(item.content)) {
            continue;
        }

        for (const content of item.content) {
            if (content && typeof content === "object" && "text" in content && typeof content.text === "string") {
                return content.text;
            }
        }
    }

    return "";
}

function parseAiResponse(text) {
    try {
        const parsed = JSON.parse(text);
        const guess = String(parsed.guess || "").trim().toLowerCase();

        return {
            guess: /^[a-z]{5}$/.test(guess) ? guess : "",
            reasoning: String(parsed.reasoning || "").trim(),
        };
    } catch (_error) {
        console.log("Could not parse OpenAI response as JSON.");
        console.log(text);

        return {
            guess: "",
            reasoning: "",
        };
    }
}

function normalizeGuessList(value) {
    if (!Array.isArray(value)) {
        return [];
    }

    return value
        .map(guess => String(guess).trim().toLowerCase())
        .filter(guess => /^[a-z]{5}$/.test(guess));
}

function normalizeBlockedClues(clues) {
    return clues
        .map(clue => String(clue).trim().toLowerCase())
        .filter(clue => /^[a-z]{5}$/.test(clue));
}

function fetchOpenAiGuess(apiKey, body) {
    return fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
    })
        .then(response => {
            if (!response.ok) {
                console.log(`OpenAI API request failed: ${response.status} ${response.statusText}`);
                return response.text()
                    .then(text => {
                        console.log(text);
                        return {
                            guess: "",
                            reasoning: "",
                        };
                    });
            }

            return response.json()
                .then(data => parseAiResponse(getOpenAiOutputText(data)));
        });
}

function requestOpenAiGuess(apiKey, clueList, latestClue, rejectedGuesses, previousGuesses, blockedClues) {
    const rejectedGuessText = rejectedGuesses.length === 0
        ? ""
        : `Private invalid answer candidates: ${rejectedGuesses.join(", ")}.`;
    const previousGuessText = previousGuesses.length === 0
        ? "No private eliminated answer candidates yet."
        : `Private eliminated answer candidates: ${previousGuesses.join(", ")}.`;
    const blockedClueText = blockedClues.length === 0
        ? "No private clue answer exclusions yet."
        : `Private clue answer exclusions: ${blockedClues.join(", ")}.`;

    return fetchOpenAiGuess(apiKey, {
        model: "gpt-5.4-mini",
        input: [
            {
                role: "system",
                content: `
You are playing a Wordle-style game. The user gives one clue each turn.
The clues build on each other. Treat the full clue history as one combined puzzle, not as separate guesses.
Find the single five-letter word that best connects all clues through meaning, situations, actions, categories, idioms, or logical associations.
Earlier clues are still active constraints. Do not ignore them just because a newer clue seems stronger.
The latest clue should narrow or redirect the connection, but your answer must still make sense with the earlier clues.
Never repeat a previous guess. Previous guesses are eliminated answers, even if they still fit the clues.
The user is not allowed to submit the answer as a clue. Every submitted clue is eliminated as the answer.
Never guess any clue word the user has given.
Apply these private constraints silently. The reasoning field must only explain why the chosen guess fits the clues.
The reasoning field must never say that the guess avoids, skips, rejects, eliminates, or does not repeat another word.
The reasoning field must never mention previous guesses, rejected guesses, clue-word restrictions, rule compliance, word validity, word length, or any private exclusion.
For each turn, think like this:
1. Interpret the first clue broadly and list likely associations.
2. Add each later clue as a new constraint that narrows or redirects the likely answer.
3. Prefer the five-letter word that best explains the full set of clues, even if a different word matches only the newest clue.
Your explanation should briefly show how the clues narrow the answer in plain English. It can mention a few candidate associations, then explain why the chosen word fits best.
In the visible explanation, use everyday wording like clues, previous clues, or clue history.
Do not use quotation marks in the visible explanation.
Start each visible explanation paragraph with a capital letter.
Only explain the meaning connection between the clues and the guess. Do not mention previous guesses, rejected guesses, clue-word restrictions, word length, English-word validity, or that the guess follows the rules.
Never write sentences like: It avoids previous guesses. It does not repeat the clue word. It is valid English. It follows the rules.
Example:
- TIME suggests associations like clock, watch, hour, minute, second, space-time, money, management, travel, or zone. A common first fit is CLOCK because it directly measures time.
- TIME and SECONDS both relate to measurement, while SECONDS can also mean second helpings or support in a contest. MINUTE is a strong fit because it connects directly to both time and seconds.
Return exactly one valid English word with exactly five letters.
The guess must be five lowercase letters only, like crane.
The guess must be a standalone English word, not a root, prefix, combining form, abbreviation, proper noun, fragment, or made-up term.
Do not return words with fewer than five letters or more than five letters.
If your first idea is invalid, choose a different common five-letter English word instead of returning an invalid form.
Include a concise explanation that mentions how the guess connects to the full clue history and how the newest clue narrowed the answer. Do not include hidden step-by-step reasoning. Do not use quotation marks in this explanation. Start each paragraph with a capital letter. Do not mention previous guesses, rejected guesses, clue-word restrictions, word length, English-word validity, rule compliance, or any word the answer avoided.
The user's clue is a hint to another word, it is not a prefix of the word itself, and is not necessarily phonetically similar.
Private constraints below are for choosing the guess only. Never mention them in the reasoning field.
${previousGuessText}
${blockedClueText}
${rejectedGuessText}
                `.trim(),
            },
            {
                role: "user",
                content: `Clue history, in order:\n${clueList}\n\nPrivate constraints for choosing the guess only:\n${previousGuessText}\n${blockedClueText}\n\nLatest clue: ${latestClue}\n\nReturn the best single five-letter English word that connects the full set of clues. In reasoning, explain only the clue meaning connection and never mention private constraints or avoided words.`,
            },
        ],
        text: {
            format: {
                type: "json_schema",
                name: "wordle_guess",
                strict: true,
                schema: {
                    type: "object",
                    additionalProperties: false,
                    properties: {
                        guess: {
                            type: "string",
                            minLength: 5,
                            maxLength: 5,
                            pattern: "^[a-z]{5}$",
                            description: "Exactly one valid five-letter English word.",
                        },
                        reasoning: {
                            type: "string",
                            description: "A concise visible explanation of how the full set of clues narrows to the guess. Explain only the meaning connection between the clues and the guess. Do not use quotation marks. Start each paragraph with a capital letter. Never mention previous guesses, rejected guesses, clue-word restrictions, avoided words, repeated words, word length, English-word validity, or rule compliance.",
                        },
                    },
                    required: ["guess", "reasoning"],
                },
            },
        },
    });
}

function tryNextGuess(context, attempt) {
    if (attempt > MAX_AI_GUESS_ATTEMPTS) {
        return Promise.resolve({
            guess: "",
            reasoning: "",
        });
    }

    return requestOpenAiGuess(
        context.apiKey,
        context.clueList,
        context.latestClue,
        context.rejectedGuesses,
        context.previousGuesses,
        context.blockedClues,
    )
        .then(aiResponse => {
            return isValidWord(aiResponse.guess)
                .then(valid => {
                    if (valid && !context.blockedGuesses.includes(aiResponse.guess)) {
                        return aiResponse;
                    }

                    const rejectedGuess = aiResponse.guess || `empty-${attempt}`;
                    console.log(`AI returned invalid guess: ${rejectedGuess}`);
                    context.rejectedGuesses.push(rejectedGuess);

                    return tryNextGuess(context, attempt + 1);
                });
        });
}

function getValidAiGuess(apiKey, clueList, latestClue, previousGuesses, blockedClues) {
    return tryNextGuess({
        apiKey,
        clueList,
        latestClue,
        previousGuesses,
        blockedClues,
        rejectedGuesses: [],
        blockedGuesses: previousGuesses.concat(blockedClues),
    }, 1);
}

function normalizeClues(body) {
    if (Array.isArray(body.clues)) {
        return body.clues
            .map(clue => String(clue).trim())
            .filter(clue => clue !== "");
    }

    return [String(body.clue || "").trim()].filter(clue => clue !== "");
}

function handleAiGuessRequest(body) {
    const clues = normalizeClues(body);
    const latestClue = clues[clues.length - 1] || "";
    const clueList = clues
        .map((clue, index) => `${index + 1}. ${clue}`)
        .join("\n");
    const previousGuesses = normalizeGuessList(body.previousGuesses);
    const blockedClues = normalizeBlockedClues(clues);
    const apiKey = Deno.env.get("OPENAI_API_KEY");

    if (!latestClue) {
        console.log("Missing clue.");
        return Promise.resolve(jsonResponse({ error: "missing_clue" }, 400));
    }

    if (!apiKey) {
        console.log("Missing OPENAI_API_KEY secret.");
        return Promise.resolve(jsonResponse({ error: "missing_api_key" }, 500));
    }

    return getValidAiGuess(apiKey, clueList, latestClue, previousGuesses, blockedClues)
        .then(aiResponse => {
            if (!aiResponse.guess) {
                return jsonResponse({ error: "no_valid_guess" }, 502);
            }

            return jsonResponse({
                guess: aiResponse.guess,
                reasoning: aiResponse.reasoning,
            });
        });
}

Deno.serve(request => {
    if (request.method === "OPTIONS") {
        return jsonResponse({ ok: true });
    }

    if (request.method !== "POST") {
        return jsonResponse({ error: "method_not_allowed" }, 405);
    }

    return request.json()
        .then(handleAiGuessRequest)
        .catch(error => {
            console.log(errorMessage(error));
            return jsonResponse({ error: "ai_guess_failed" }, 502);
        });
});

const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Content-Type": "application/json",
};

function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: CORS_HEADERS,
    });
}

function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}

function normalizeClue(value) {
    return String(value || "").trim().toLowerCase();
}

function validateEnglishWord(clue) {
    const apiKey = Deno.env.get("WORDS_API_KEY");

    if (!apiKey) {
        console.log("Missing WORDS_API_KEY secret.");
        return Promise.resolve(jsonResponse({ valid: false, error: "missing_api_key" }, 500));
    }

    return fetch(`https://wordsapiv1.p.rapidapi.com/words/${encodeURIComponent(clue)}`, {
        headers: {
            "Accept": "application/json",
            "X-Mashape-Key": apiKey,
            "X-RapidAPI-Key": apiKey,
            "X-RapidAPI-Host": "wordsapiv1.p.rapidapi.com",
        },
    })
        .then(response => {
            if (response.status === 404) {
                return jsonResponse({ valid: false });
            }

            if (!response.ok) {
                console.log(`WordsAPI request failed: ${response.status} ${response.statusText}`);
                return response.text()
                    .then(text => {
                        console.log(text);
                        return jsonResponse({ valid: false, error: "word_api_failed" }, 502);
                    });
            }

            return response.json()
                .then(data => {
                    const valid = data
                        && typeof data === "object"
                        && "word" in data
                        && String(data.word).toLowerCase() === clue;

                    return jsonResponse({ valid: Boolean(valid) });
                });
        })
        .catch(error => {
            console.log(errorMessage(error));
            return jsonResponse({ valid: false, error: "word_api_failed" }, 502);
        });
}

Deno.serve(request => {
    if (request.method === "OPTIONS") {
        return jsonResponse({ ok: true });
    }

    if (request.method !== "POST") {
        return jsonResponse({ valid: false, error: "method_not_allowed" }, 405);
    }

    return request.json()
        .then(body => {
            const clue = normalizeClue(body.clue);

            if (!/^[a-z]+$/.test(clue)) {
                return jsonResponse({ valid: false });
            }

            return validateEnglishWord(clue);
        })
        .catch(error => {
            console.log(errorMessage(error));
            return jsonResponse({ valid: false, error: "invalid_request" }, 400);
        });
});

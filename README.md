# Claudle

A reverse Wordle game where you give one-word clues to help Claude guess the secret 5-letter word.

## How to Play

1. Each day there's a new 5-letter target word
2. You can see the word, but Claude can't
3. Give Claude one-word clues to help it guess
4. Claude will make a guess based on your clue
5. Like Wordle, letters are colored to show correct positions (green), present but wrong position (yellow), or absent (gray)
6. You have 6 turns to help Claude guess the word
7. After the game, you can see Claude's reasoning for each guess

## Tech Stack

- Vanilla HTML, CSS, and JavaScript
- [Supabase](https://supabase.com) for the backend (word database and edge functions)
- Claude API for AI guessing

## Development

Clone the repo and open `index.html` in a browser, or serve it with any static file server:

```bash
npx serve .
```

The game requires the Supabase backend to be running for word fetching and AI guessing to work.

## Accessibility

- Full keyboard navigation
- Screen reader announcements for guesses and game state
- Respects `prefers-reduced-motion` for tile animations

## License

MIT

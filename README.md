# Snake Word Battle

A friendly **picture word game for young kids (ages 5–8)** who are just starting
to read and type. Silly cartoon snakes slide down the screen carrying a big
picture card — an animal or a fruit — and a word with some letters missing.
Finish the word to zap each snake with the frog wizard's magic wand before it
reaches the bottom!

Built for poidh bounty #1573 — https://poidh.xyz/base/bounty/1573

**▶ Play it live: https://html.cafe/xa456a2c7**

## How to play

There are **two kinds of snakes**:

- **Missing-letter snakes** (Levels 1–5): the card shows a picture and its word
  with 1 or 2 letters missing, shown as empty tiles — a cat picture with
  `c _ t`. Pick the missing letter from the **3 big letter buttons**, or type
  it on the keyboard. The right letter fills the tile green with a happy chime;
  a wrong pick only wobbles the card gently — there is never any punishment.
  After 2 wrong picks, the right button starts to pulse as a hint.
- **Full-word snakes** (Levels 4–5): the whole word is hidden — a row of empty
  tiles under the picture. Type the word letter by letter (physical keyboard or
  the clickable on-screen keyboard). Correct letters fill in green, in order.
  After 3 wrong tries on the same letter, the needed key on the on-screen
  keyboard gently pulses as a hint.

More rules that keep it kind for beginners:

- One snake at a time, sliding down slowly — plenty of time to think.
- The on-screen keyboard is **never** pre-highlighted: kids think first,
  hints only appear after a few wrong tries.
- If a snake reaches the dashed line at the bottom, you lose one of 5 hearts.
- Finish a level's words and a big **Boss Snake** wearing a crown appears.
  Beat it to earn up to 3 stars and move to the next level. On Levels 3+ the
  Boss needs two words; the Level 5 Boss hides its second word completely —
  a full-word word!

## Difficulty — gentle on purpose

The game starts *extremely* easy and ramps up in small steps:

| Level | Snake types | Words | Missing letters |
|-------|-------------|-------|-----------------|
| 1 | Missing-letter only | 3-letter words (cat, dog, pig…) | Exactly 1 — always the middle vowel (`c_t`) |
| 2 | Missing-letter only | 3–4 letter words | 1, any position |
| 3 | Missing-letter only | 4–5 letter words | 1, then some with 2 |
| 4 | Missing-letter **and** full-word, ~half each | 5–6 letters (missing) · 4–5 letters typed in full | 2 |
| 5 | Missing-letter **and** full-word, ~half each | The longest simple words (banana, orange, monkey, rabbit, zebra…) | 2 (Boss: 3, then a full word) |

Every word is an animal or a fruit from a young child's everyday world —
no difficult words, ever. Snakes only get a tiny bit faster each level.

## Features

- Score, stars, hearts, level indicator, combo counter, and a level progress bar
- Big emoji picture cards, slithering sine-wave snakes, magic zap beams,
  star-burst particles, and level-complete confetti
- Sound effects made entirely with the WebAudio API (no audio files) + mute button
- Pause and restart buttons
- Start screen, level-complete celebration, game-over and win screens
- Works with a physical keyboard, big touch-friendly letter buttons, and a
  fully clickable on-screen keyboard for tablet players
- Responsive layout for desktop and tablet

## Run it locally

No build step and no dependencies — it's plain HTML, CSS, and JavaScript.

Option 1: just open `index.html` in a browser.

Option 2: serve the folder with any static server, e.g.

```bash
npx serve .
# or
python3 -m http.server 8000
```

then visit `http://localhost:8000`.

## Files

- `index.html` — page, HUD, overlays, and Open Graph tags
- `style.css` — bright, kid-friendly styling
- `game.js` — all game logic (canvas rendering, WebAudio sounds, input)
- `og-image.png` — social share image (referenced by the Open Graph tags)

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Neozyx.

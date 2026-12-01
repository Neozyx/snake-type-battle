# Snake Type Battle

A friendly, rail-shooter-style **typing game for young kids (ages 5–8)** who are just
starting to learn the keyboard. Silly cartoon snakes slide down the screen carrying
word bubbles — type the letters of the word to zap each snake with the frog wizard's
magic wand before it reaches the bottom!

Built for poidh bounty #1573 — https://poidh.xyz/base/bounty/1573

**▶ Play it live: https://html.cafe/xa456a2c7**

## How to play

- Press **Start Playing!** and look at the word bubble on the snake closest to the bottom.
- Type the letters one by one. Correct letters turn green; a wrong key just wobbles
  the bubble gently — there is no punishment for mistakes.
- The next key to press glows on the on-screen keyboard (and the next letter is
  underlined in the bubble), so beginners can always find their way.
- If a snake reaches the dashed line at the bottom, you lose one of your 5 hearts.
- Finish a level's snakes and a big **Boss Snake** appears wearing a crown. Beat it
  to earn up to 3 stars and move to the next level.
- Works with a physical keyboard, and the on-screen keyboard is fully clickable
  for tablet players.

## Difficulty — gentle on purpose

The game starts *extremely* easy and ramps up in small steps tied to the levels:

| Level | Words | What changes |
|-------|-------|--------------|
| 1 | Single letters only (a, b, c…) — about 10 of them, one slow snake at a time | Learn where the keys are |
| 2 | Tiny 2-letter words (at, in, on, go…) | A second snake may appear |
| 3 | Simple 3-letter words (cat, dog, sun…) | Boss needs its word typed twice from here on |
| 4 | Everyday 4-letter words (fish, cake, ball…) | Up to 3 snakes, a touch faster |
| 5 | Easy 5-letter words (apple, happy, water…) | The final Boss Snake |

Every word is from a young child's everyday vocabulary — no difficult words, ever.
Speed and snake count only increase slightly per level, never in sudden jumps.

## Features

- Score, stars, hearts, level indicator, combo counter, and a level progress bar
- Slithering sine-wave snakes, magic zap beams, star-burst particles, and confetti
- Sound effects made entirely with the WebAudio API (no audio files) + mute button
- Pause and restart buttons
- Start screen, level-complete celebration, game-over and win screens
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

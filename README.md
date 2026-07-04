# Snake Byte

A browser homage to **Snake Byte**, Chuck Sommerville's 1982 Apple II game
(published by Sirius Software), rendered the way it would have looked on a
green phosphor monochrome monitor.

This is a from-scratch recreation built with plain HTML5 canvas and
JavaScript — it does not use any original game code, disk images, or audio
files. Sound effects are synthesized live with the Web Audio API in the
spirit of the Apple II speaker's simple square-wave beeps.

## Running it

No build step required. Either:

- Open `index.html` directly in Chrome, or
- Serve the folder and browse to it:
  ```
  python3 -m http.server 8000
  ```
  then open `http://localhost:8000/`.

Click the page once after it loads to unlock audio (required by browser
autoplay policy).

## Controls

- Arrow keys or WASD to steer the snake.
- Space to start / retry after game over.
- You can't reverse directly into your own tail (matches the original's
  turn-only-not-reverse rule).

## Gameplay

- Eat the required number of apples in each level. Apples add score and
  grow the snake.
- Crashing into a fence, the outer wall, or your own body costs a life
  ("snake"). You start with 3.
- Two tension bars creep up the sides of the arena. If one fills before you
  eat the next apple, 3 extra apples are added to the level's requirement —
  a penalty straight out of the original.
- Once the apple quota is met, a gate opens in the top fence. Steer the
  snake through it to clear the level and gain an extra life.
- Fence complexity escalates level to level, from an empty box up through
  zigzags, nested rings, spirals, and pillar fields.

## Notes on authenticity

The HUD field names (SCORE / HI SCORE / APPLES LEFT / VALUE / SNAKES LEFT /
LEVEL) and the fence/snake/apple rendering style are modeled closely on
reference screenshots and video of the original Apple II release, then
re-rendered in a single green hue at varying brightness to simulate how a
monochrome green monitor would have displayed the original's color hi-res
graphics. Level fence layouts, exact timing, and audio are original
re-implementations, not extracted assets.

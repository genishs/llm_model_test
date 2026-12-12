# Tetris (Atari 1988)

A browser-based Tetris clone replicating the Atari 2600 / 1988 arcade experience. Runs directly from your browser — no installation, build step, or server required.

## Files

| File | Description |
|------|-------------|
| `index.html` | Game structure: board canvas, next piece canvas, score panels, start/game-over layers |
| `style.css` | Atari CRT styling (scanlines, neon text, arcade cabinet look) |
| `script.js` | All game logic: pieces, grid, rendering, audio, input |
| `README.md` | This file |

## How to Play

1. Open `index.html` in any modern browser (Chrome, Firefox, Edge, Safari).
2. Press **Enter** to start.
3. Clear lines to score points. Level up every 10 lines.

## Controls

| Key | Action |
|-----|--------|
| **← / →** | Move left / right |
| **↓** | Soft drop (hold for faster fall) |
| **↑** | Rotate clockwise |
| **Z** | Rotate counter-clockwise |
| **Space** | Hard drop |
| **Enter** | Start / Restart |
| **P** | Pause / Resume |

## Scoring (NES/arcade style)

- 1 line: `40 × (level + 1)`
- 2 lines: `100 × (level + 1)`
- 3 lines: `300 × (level + 1)`
- 4 lines: `1200 × (level + 1)`

## Features

- 7 tetrominoes (I, O, T, S, Z, J, L) with classic Atari colors
- 7-bag randomizer for fair piece distribution
- Lock delay with drop-cancel and DAS (delayed auto-shift)
- Ghost piece showing where the piece will land
- Next piece preview
- Level-based speed curve (20 levels)
- Sound effects via Web Audio API (square/triangle waves)
- CRT scanline visual effect

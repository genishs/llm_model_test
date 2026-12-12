# Tetris (Atari 1988)

A browser-based Tetris clone replicating the Atari 2600 / 1988 arcade experience. Runs directly from your browser — no installation, build step, or server required.

## Files

| File | Description |
|------|-------------|
| `index.html` | Game structure: board canvas, next piece canvas, score panels, start/game-over layers, touch buttons |
| `style.css` | Atari CRT styling (scanlines, neon text, arcade cabinet look) |
| `script.js` | All game logic: pieces, grid, rendering, audio, input, credits, continue |
| `README.md` | This file |

## How to Play

1. Open `index.html` in any modern browser (Chrome, Firefox, Edge, Safari).
2. You start with **3 credits**. Press **Enter** (or the touch ▶ button) to start.
3. Clear lines to score points. Level up every 10 lines.
4. When the game ends, insert a coin to continue (see below).

## Credits & Continue

- **Credit display**: Your remaining credits are shown in the **COINS** panel (left side).
- **Inserting coins**: Press **C** on the keyboard or tap the **🪙 coin button** (touch) to add 1 credit.
- **Starting the game**: 1 credit is spent when you start. If you have no credits, press **C** to add one.
- **Continue**: After **GAME OVER**, a countdown screen appears (10 seconds). Press **C** (or the 🪙 button) to spend 1 credit and continue from where you stopped. Your **score and level are maintained**.
- If you do not continue within 10 seconds, you return to the **title screen** (credits are kept, score resets).
- **Restart**: Press **R** during play to restart the current game for free.

## Controls

| Key / Button | Action |
|-----|--------|
| **← / →** | Move left / right |
| **↓** | Soft drop (hold for faster fall) |
| **↑** | Rotate clockwise |
| **Z** | Rotate counter-clockwise |
| **Space** | Hard drop |
| **C** | Insert coin (1 credit) |
| **Enter** | Start / Continue (game over) |
| **P** | Pause / Resume |
| **R** | Restart current game |
| **Touch** | Use the buttons at the bottom of the screen |

## Level Rules

- Every **10 cleared lines** raises the level.
- Level is capped at **20**.
- Higher level = **faster piece falling speed** (20 speed tiers).
- Current level is displayed in the **LEVEL** panel.

## Scoring (NES/arcade style)

- 1 line: `40 × (level + 1)`
- 2 lines: `100 × (level + 1)`
- 3 lines: `300 × (level + 1)`
- 4 lines: `1200 × (level + 1)`
- Soft drop: `1 × (level + 1)` per cell
- Hard drop: `2 × (level + 1)` per cell

## Features

- 7 tetrominoes (I, O, T, S, Z, J, L) with classic Atari colors
- 7-bag randomizer for fair piece distribution
- Lock delay with drop-cancel and DAS (delayed auto-shift)
- Ghost piece showing where the piece will land
- Next piece preview
- Level-based speed curve (20 levels)
- Arcade-style credits & continue system
- Sound effects via Web Audio API (square/triangle waves)
- CRT scanline visual effect
- Touch controls for mobile devices

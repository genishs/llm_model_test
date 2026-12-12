# Atari Style Tetris

A retro-inspired Tetris game implemented in HTML5, CSS3, and Vanilla JavaScript. This game mimics the classic Atari Games (1988) aesthetic and gameplay.

## Features
- **Retro Visuals:** High-contrast colors and a minimalist interface reminiscent of 80s arcade cabinets.
- **Classic Gameplay:** Standard Tetris mechanics including piece rotation, line clearing, and increasing difficulty.
- **Next Piece Preview:** See your next piece before it appears.
- **Score & Line Tracking:** Track your progress and high scores.
- **Responsive Design:** Play on desktop with keyboard or on mobile with on-screen touch controls.
- **Zero Dependencies:** No installation, building, or servers required. Runs directly in any modern web browser.

## Files
- `index.html`: The complete game implementation (HTML, CSS, and JS in one file).

## How to Run
1. Download or clone this folder.
2. Open `index.html` in any modern web browser (Chrome, Firefox, Edge, Safari).

## Controls
### Desktop (Keyboard)
| Action | Key |
| :--- | :--- |
| **Move Left** | `[←]` Left Arrow |
| **Move Right** | `[→]` Right Arrow |
| **Rotate Piece** | `[↑]` Up Arrow |
| **Soft Drop** | `[↓]` Down Arrow |

### Mobile (Touch)
Use the on-screen buttons:
- **ROTATE**: Rotates the current piece.
- **LEFT / RIGHT**: Moves the piece left or right.
- **DROP**: Soft drops the piece immediately.

## Technical Details
- Built with **Vanilla JavaScript** (no external libraries like jQuery or React).
- Uses **HTML5 Canvas API** for high-performance rendering.
- Uses **CSS3** for responsive and retro-themed styling.
- Implements a custom game loop using `requestAnimationFrame`.
`,filePath:
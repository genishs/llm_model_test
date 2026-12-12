# Arcade Tetris

An arcade-style Tetris game with levels, credits, and continue features.

## Rules

### Level System
- You start at **Level 1**.
- Every **10 lines** cleared, you advance to the next level.
- As you level up, the pieces fall faster, making the game more challenging.

### Credit & Continue System
- **Credits**: To start or continue, you need credits.
- **Adding Credits**: 
  - Press the **'C'** key on your keyboard.
  - Tap the **'ADD CREDIT'** button on the touch controls.
- **Starting the Game**: Once you have credits, a **START** button will appear on the title screen.
- **Continue**: When you lose (Game Over), you have **10 seconds** to use 1 credit to continue your game.
  - Your score, lines, and level are preserved if you continue.
  - If you don't continue in time, you are returned to the Title screen.

## Controls

### Keyboard
| Key | Action |
|---|---|
| `←` / `→` | Move Piece |
| `↑` | Rotate Piece |
| `↓` | Soft Drop |
| `C` | Add Credit |
| `Space` | Start Game (on Title screen) |

### Touch Controls
- **Buttons on screen**: Left, Right, Rotate, and Drop.
- **ADD CREDIT**: Tap the red button to add a credit.
- **On-screen buttons**: Use the buttons that appear during Title or Game Over screens to Start or Continue.

## Requirements
- A modern web browser.
- No installation or build step required. Just open `index.html`.

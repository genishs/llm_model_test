# Dragon Flight (Fan-made HTML5 Game)

A vertical scrolling shooting game inspired by the classic "Dragon Flight" mobile game.

## Introduction
In this game, you control a dragon flying upwards, battling waves of enemies and bosses while collecting coins and power-ups. The goal is to fly as far as possible and achieve the highest score.

## How to Run
1. Open the `index.html` file in any modern web browser (Chrome, Firefox, Edge, etc.).
2. No installation, build process, or server is required.

## Controls
- **Keyboard**: 
  - `←` (Left Arrow) and `→` (Right Arrow): Move dragon horizontally.
  - `C` key: Insert Credit Coin.
- **Mouse**: Move the mouse horizontally to control the dragon's position.
- **Touch**: Drag your finger horizontally on the screen to move the dragon.
- **Automatic**: The dragon attacks automatically.

## Arcade Features
### Credits System
- You must have at least **1 Credit** to start a new game.
- Use the **Insert Coin** button or press the `C` key to add credits.
- Starting a game or continuing after death consumes 1 credit.

### Stage System
- The game is divided into **Stages**.
- Defeating a **Boss** advances you to the next stage.
- As the stage increases, enemies become faster and have more health.

### Continue System
- When you die, a **Continue Screen** appears with a 10-second countdown.
- If you have credits, you can use one to **Continue** and resume from the exact point of death (maintaining your current score, distance, and stage).
- If the timer reaches 0, you will see your final stats and return to the title screen.

## Game Mechanics
- **Enemies**: Appear in rows. They have varying health and will destroy you on contact.
- **Meteors**: Watch out for red warning zones! Meteors will fall shortly after a warning appears.
- **Bosses**: Appear periodically. They have significantly more health and are tougher to defeat.
- **Items**:
  - **Attack Power-up**: Increases your firepower.
  - **Magnet**: Automatically pulls nearby coins toward you.
  - **Shield**: Protects you from one collision with an enemy.
- **Progression**: As you fly further and advance in stages, enemies become faster and tougher.

## File Structure
- `index.html`: Main HTML structure and UI layout.
- `style.css`: Visual styling for the game canvas and UI overlays.
- `game.js`: Core game logic, including physics, spawning, and rendering.

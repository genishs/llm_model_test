# Dragon Flight

A complete, procedural-graphics, Web Audio-powered HTML5 vertical scrolling shooter.

## Description

Dragon Flight is a fast-paced arcade shooter where you control a dragon navigating through a dangerous sky. Dodge meteors, destroy enemy dragons, collect coins and power-ups, and survive as the difficulty ramps up!

## Features

- **Procedural Graphics**: All visuals are rendered using HTML5 Canvas API. No external images required.
- **Web Audio Synthesis**: All sound effects (shooting, explosions, coins, power-ups) are synthesized in real-time using the Web Audio API.
- **Dynamic Difficulty**: Game speed and enemy toughness increase over time.
- **Power-ups**: 
  - **Fire Rate**: Faster projectiles.
  - **Magnet**: Automatically pulls coins towards the player.
  - **Shield**: Protects from the next collision.
- **Boss Fights**: Powerful enemies appear at score milestones.
- **Meteor Strikes**: Watch for warning lines before meteors fall from the sky.

## Installation & Running

No installation is required.

1. Download the source files (`index.html`, `style.css`, `game.js`, `README.md`).
2. Open `index.html` in any modern web browser (Chrome, Firefox, Edge, Safari).

## Controls

### Keyboard
| Action | Key |
| :--- | :--- |
| **Move Left** | Left Arrow / A |
| **Move Right** | Right Arrow / D |
| **Shoot** | Automatic |

### Mouse
- **Move**: Move mouse left/right to control the dragon.
- **Shoot**: Automatic.

### Touch (Mobile)
- **Move**: Drag your finger left or right anywhere on the screen.
- **Shoot**: Automatic.

## File Structure

- `index.html`: The entry point and game UI structure.
- `style.css`: Layout and UI styling.
- `game.js`: The core game engine, entity logic, and audio synthesis.
- `README.md`: Documentation.

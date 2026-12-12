# Cyber Sentry

Cyber Sentry is a minimalist web-based tower defense game where you protect your system core from incoming virus attacks.

## How to Play
1. Open `index.html` in any modern web browser.
2. Click the **START GAME** button to begin.
3. Click anywhere on the game field to place a **Sentry Tower**.
4. Sentry Towers automatically target and shoot the nearest virus.

## Rules
- **Goal**: Prevent viruses (red squares) from reaching the left edge of the screen.
- **Resources**: You start with 100 credits. Each tower costs 25 credits.
- **Rewards**: Destroying a virus grants you 10 credits.
- **Health**: Your system core has 10 health. If a virus reaches the left edge, you lose 1 health.
- **Difficulty**: As time passes, the wave number increases, making viruses faster and tougher.
- **Boss Battles**: Every 4th wave (4, 8, 12, etc.) is a Boss Wave. Bosses are larger, have significantly more HP, and move in a zig-zag pattern.
- **Game Over**: The game ends when your health reaches 0.

## Controls
- **Mouse Click**: Place Tower (Cost: 25 Credits)
- **Touch Tap**: Place Tower (Cost: 25 Credits)

## File Structure
- `index.html`: Main entry point and UI layout.
- `style.css`: Neon-themed styles for the game interface.
- `game.js`: Game logic, including entity management, combat, and rendering.

## Licenses
- This game is an original implementation using vanilla JavaScript and CSS. No external libraries or assets were used.

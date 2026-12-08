import './styles/main.css';
import { Game } from './core/Game.js';

function startGame() {
  const game = new Game();
  window.__pythagorasGame = game;
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', startGame);
} else {
  startGame();
}

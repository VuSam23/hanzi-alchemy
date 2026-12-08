import { gameController } from './controllers/game-controller.js';

window.addEventListener('DOMContentLoaded', () => {
    gameController.init();
});

window.addEventListener('resize', () => {
    gameController.handleResize();
});


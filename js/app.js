import { gameController } from './controllers/game-controller.js';
import { initUpdateChecker } from './services/update-service.js';

window.addEventListener('DOMContentLoaded', () => {
    gameController.init();
    initUpdateChecker();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
});

window.addEventListener('resize', () => {
    gameController.handleResize();
});


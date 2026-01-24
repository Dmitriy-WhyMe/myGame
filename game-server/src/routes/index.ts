import express from 'express';
import { GameController } from '../api/controllers/GameController';
import { GameService } from '../services/GameService';

const router = express.Router();

const gameService = new GameService();
const gameController = new GameController(gameService);

// Все маршруты через единый контроллер
router.get('/game/state', gameController.getGameState);
router.post('/game/buildings/construct', gameController.constructBuilding);
router.post('/game/buildings/upgrade', gameController.upgradeBuilding);
router.post('/game/buildings/complete', gameController.completeBuilding);
router.post('/game/resources/update', gameController.updateResources);

// Можно добавить отдельные эндпоинты для удобства
router.get('/resources', (req, res) => {
	gameController.getGameState(req, res);
});

router.get('/buildings', (req, res) => {
	gameController.getGameState(req, res);
});

export default router;

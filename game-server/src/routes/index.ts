import { registerStorageRoutes } from './storage.routes';
// src/routes/index.ts
import express from 'express';
import path from 'path';

import { registerInboxRoutes } from './inbox.routes';
import { registerResearchAutoRoutes } from './research-auto.routes';
import { registerGameRoutes } from './game.routes';
import { registerAuthRoutes } from './auth.routes';
import { registerHealthRoutes } from './health.routes';

import type { GameService } from '../services/GameService';
import type { GameController } from '../api/controllers/GameController';
import type { createAuthController } from '../api/controllers/AuthController';
import { registerMapRoutes } from './map.routes';
import { ProfileController } from '../api/controllers/ProfileController';
import { registerProfileRoutes } from './profile.routes';

type Deps = {
	gameService: GameService;
	gameController: GameController;
	authController: ReturnType<typeof createAuthController>;
};

export function registerRoutes(app: express.Application, deps: Deps) {
	// удобно: сохранить зависимости
	app.locals.gameService = deps.gameService;

	app.get('/', (_req, res) => {
		res.json({
			message: '🎮 Game Server API',
			timestamp: new Date().toISOString(),
		});
	});

	registerHealthRoutes(app);
	registerAuthRoutes(app, deps.authController);
	registerMapRoutes(app);
	registerGameRoutes(app, deps.gameController);
	registerInboxRoutes(app, deps.gameService);
	registerStorageRoutes(app, deps.gameService);
	registerResearchAutoRoutes(app, deps.gameService);

	// static
	app.use(express.static(path.join(__dirname, '../../public')));

	// 404
	app.use('*', (req, res) => {
		res.status(404).json({
			error: 'Маршрут не найден',
			path: req.originalUrl,
			timestamp: new Date().toISOString(),
		});
	});

	const profileController = new ProfileController(deps.gameService);
	registerProfileRoutes(app, profileController);
}

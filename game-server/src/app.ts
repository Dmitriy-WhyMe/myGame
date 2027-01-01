// src/app.ts
import express from 'express';
import http from 'http';
import { config } from 'dotenv';

import { createMiddleware } from './middleware';
import { registerRoutes } from './routes';
import { setupWebSocket } from './ws';

import { GameService } from './services/GameService';
import { GameController } from './api/controllers/GameController';
import { createAuthController } from './api/controllers/AuthController';

config();

export default class App {
	public app: express.Application;
	private server?: http.Server;
	private readonly port: number | string;

	constructor() {
		this.app = express();
		this.port = process.env.PORT || 8080;

		const gameService = new GameService();
		const gameController = new GameController(gameService);
		const authController = createAuthController(gameService);

		// middleware
		createMiddleware(this.app);

		// routes
		registerRoutes(this.app, { gameService, gameController, authController });

		// error handler (можно вынести тоже)
		this.app.use(
			(
				err: unknown,
				_req: express.Request,
				res: express.Response,
				_next: express.NextFunction
			) => {
				console.error('Ошибка:', err);
				res
					.status(500)
					.json({
						error: 'Внутренняя ошибка сервера',
						timestamp: new Date().toISOString(),
					});
			}
		);
	}

	public start(): http.Server {
		this.server = this.app.listen(this.port, () => {
			console.log(`✅ HTTP сервер: http://localhost:${this.port}`);
			console.log(`📡 WebSocket: ws://localhost:${this.port}/ws`);
		});

		// ws
		setupWebSocket(this.server, {
			gameService: (this.app.locals.gameService as any) ?? undefined,
		});

		const game=this.app.locals.gameService as GameService;
		game.startResearchScheduler();
		this.server.once('close',()=>game.stopResearchScheduler());
		return this.server;
	}

	public getServer(): http.Server | undefined {
		return this.server;
	}
}

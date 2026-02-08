import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { config } from 'dotenv';
import path from 'path';
import fs from 'fs';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { GameService } from './services/GameService';
import { GameController } from './api/controllers/GameController';
import { createAuthController } from './api/controllers/AuthController';
import {
	PlayerRace,
	Possession,
	Teraine,
	TypePossession,
	playerProfile,
} from './types/playerProfile.types';
import { getVarsResource } from './config/resource/loader';

const USERS_FILE = path.resolve(__dirname, '/data/users.json');

type UsersFileSchema = {
	users: Array<{
		id: number;
		login: string;
		password: string;
		race: PlayerRace;
	}>;
};

function loadUsersSafe(): UsersFileSchema {
	try {
		if (!fs.existsSync(USERS_FILE)) return { users: [] };
		const raw = fs.readFileSync(USERS_FILE, 'utf-8');
		const parsed = JSON.parse(raw);
		if (!parsed || !Array.isArray(parsed.users)) return { users: [] };
		return parsed;
	} catch {
		return { users: [] };
	}
}

config();

type WSWithProfile = WebSocket & { profileId?: number };

class App {
	public app: express.Application;
	private port: number | string;
	private server?: http.Server;
	private wss?: WebSocketServer;

	private gameController: GameController;
	private gameService: GameService;

	private authController: ReturnType<typeof createAuthController>;

	constructor() {
		this.app = express();
		this.port = process.env.PORT || 8080;

		this.gameService = new GameService();
		this.gameController = new GameController(this.gameService);

		this.authController = createAuthController(this.gameService);

		this.initializeMiddleware();
		this.initializeRoutes();
		this.initializeErrorHandling();
		this.initializeStaticFiles();
	}

	private getVarsResourceConfig() {
		return getVarsResource();
	}

	private buildDefaultProfile(userId: number, race: PlayerRace): playerProfile {
		const now = Date.now();
		const { resource } = this.getVarsResourceConfig();

		const possession: Possession = {
			id: 1,
			title: 'Поселение',
			type: TypePossession.Ownership,
			numberOfCells: 51,
			mainBuildingLvl: 5,
			teraine: Teraine.Forest,
			buildings: [],
			people: {
				count: resource.basePeople,
				totalCount: resource.basePeople,
				workersOccupied: 0,
				buildersOccupied: 0,
				productionPerHour: resource.basePeopleProductionPerHour,
				maxCapacity: resource.basePeopleMaxCapacity,
				lastUpdated: now,
			},
			resources: {
				ore: {
					count: resource.baseOre,
					productionPerHour: resource.baseOreProductionPerHour,
					maxCapacity: 0,
					lastUpdated: now,
				},
				gold: {
					count: resource.baseGold,
					productionPerHour: resource.baseGoldProductionPerHour,
					maxCapacity: 0,
					lastUpdated: now,
				},
				wood: {
					count: resource.baseWood,
					productionPerHour: resource.baseWoodProductionPerHour,
					maxCapacity: 0,
					lastUpdated: now,
				},
			},
		};

		return {
			id: userId,
			race,
			rating: 0,
			availableBuildings: [],
			possessions: [possession],
		};
	}

	private ensureProfileInMemory(profileId: number): boolean {
		if (this.gameService.getProfile(profileId)) return true;

		const usersData = loadUsersSafe();
		const user = usersData.users.find((u) => u.id === profileId);
		if (!user) return false;

		const profile = this.buildDefaultProfile(user.id, user.race);
		this.gameService.createProfile(profile);
		return true;
	}

	private initializeMiddleware(): void {
		this.app.use(helmet());

		this.app.use(
			cors({
				origin: process.env.CLIENT_URL || 'http://localhost:5173',
				credentials: true,
			})
		);

		if (process.env.NODE_ENV !== 'production') {
			this.app.use(morgan('dev'));
		}

		const limiter = rateLimit({
			windowMs: 15 * 60 * 1000,
			max: 100,
			message: 'Слишком много запросов с этого IP',
		});
		this.app.use('/api/', limiter);

		this.app.use(express.json({ limit: '10mb' }));
		this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

		this.app.use(compression());

		this.app.get('/health', (req, res) => {
			res.status(200).json({
				status: 'ok',
				timestamp: new Date().toISOString(),
				uptime: process.uptime(),
				services: {
					gameService: 'running',
					ws: 'running',
				},
			});
		});
	}

	private initializeStaticFiles(): void {
		this.app.use(express.static(path.join(__dirname, '../public')));
	}

	private initializeRoutes(): void {
		this.app.get('/', (req, res) => {
			res.json({
				message: '🎮 Game Server API',
				version: '2.0.0',
				endpoints: {
					auth: {
						register: 'POST /api/auth/register',
						login: 'POST /api/auth/login',
						deleteProfile: 'POST /api/auth/delete',
					},
					http: {
						gameState: 'GET /api/game/state (legacy)',
						constructBuilding: 'POST /api/game/buildings/construct (legacy)',
						upgradeBuilding: 'POST /api/game/buildings/upgrade (legacy)',
						deleteBuilding: 'POST /api/game/buildings/delete (legacy)',
						completeBuilding: 'POST /api/game/buildings/complete (legacy)',
						updateResource: 'POST /api/game/resources/update (legacy)',
					},
					ws: 'ws://localhost:<port>/ws?profileId=<id>',
					health: '/health',
				},
				features: [
					'Real-time обновления через WebSocket',
					'Multi-profile GameService (profileId на соединение)',
					'Регистрация/авторизация через POST',
				],
				timestamp: new Date().toISOString(),
			});
		});

		this.app.post('/api/auth/register', this.authController.register);
		this.app.post('/api/auth/login', this.authController.login);
		this.app.post('/api/auth/delete', this.authController.deleteProfile);

		this.app.get('/api/game/state', (req, res) => {
			(req as any).body = (req as any).body || {};
			if (typeof (req.query as any).profileId !== 'undefined') {
				(req as any).body.profileId = Number((req.query as any).profileId);
			}
			return this.gameController.getGameState(req as any, res as any);
		});

		this.app.post(
			'/api/game/buildings/construct',
			this.gameController.constructBuilding
		);
		this.app.post(
			'/api/game/buildings/upgrade',
			this.gameController.upgradeBuilding
		);
		this.app.post(
			'/api/game/buildings/delete',
			this.gameController.deleteBuilding
		);
		this.app.post(
			'/api/game/buildings/complete',
			this.gameController.completeBuilding
		);
		this.app.post(
			'/api/game/resources/update',
			this.gameController.updateResources
		);

		this.app.get('/api/resources', (req, res) => {
			(req as any).body = (req as any).body || {};
			if (typeof (req.query as any).profileId !== 'undefined') {
				(req as any).body.profileId = Number((req.query as any).profileId);
			}
			return this.gameController.getGameState(req as any, res as any);
		});

		this.app.get('/api/buildings', (req, res) => {
			(req as any).body = (req as any).body || {};
			if (typeof (req.query as any).profileId !== 'undefined') {
				(req as any).body.profileId = Number((req.query as any).profileId);
			}
			return this.gameController.getGameState(req as any, res as any);
		});

		this.app.use('*', (req, res) => {
			res.status(404).json({
				error: 'Маршрут не найден',
				path: req.originalUrl,
				timestamp: new Date().toISOString(),
			});
		});
	}

	private initializeErrorHandling(): void {
		this.app.use(
			(
				err: any,
				req: express.Request,
				res: express.Response,
				next: express.NextFunction
			) => {
				console.error('Ошибка:', err);
				res.status(err.status || 500).json({
					error: err.message || 'Внутренняя ошибка сервера',
					timestamp: new Date().toISOString(),
				});
			}
		);
	}

	private setupWebSocket(): void {
		if (!this.server) return;

		this.wss = new WebSocketServer({
			server: this.server,
			path: '/ws',
		});

		const GAME_UPDATE_INTERVAL = 1000;

		this.wss.on('connection', (wsBase: WebSocket, req) => {
			const ws = wsBase as WSWithProfile;

			try {
				const url = new URL(req.url || '', `http://${req.headers.host}`);
				const profileIdRaw = url.searchParams.get('profileId');
				const profileId = profileIdRaw ? Number(profileIdRaw) : undefined;

				if (typeof profileId === 'number' && Number.isFinite(profileId)) {
					ws.profileId = profileId;
				}
			} catch {
				// ignore
			}

			console.log(
				'✅ Новое WebSocket подключение',
				ws.profileId ? `(profileId=${ws.profileId})` : ''
			);

			const sendError = (message: string) => {
				if (ws.readyState !== WebSocket.OPEN) return;
				ws.send(
					JSON.stringify({ type: 'error', message, timestamp: Date.now() })
				);
			};

			const sendGameUpdate = () => {
				try {
					const profileId = ws.profileId;

					if (typeof profileId !== 'number') {
						sendError('profileId is required. Connect with /ws?profileId=<id>');
						ws.close(1008, 'profileId required');
						return;
					}

					if (!this.ensureProfileInMemory(profileId)) {
						sendError('Profile not found (not initialized yet)');
						return;
					}

					const gameState = this.gameService.getGameState(profileId);

					if (ws.readyState === WebSocket.OPEN) {
						ws.send(
							JSON.stringify({
								type: 'game-update',
								data: gameState,
								timestamp: Date.now(),
							})
						);
					}
				} catch (error) {
					console.error('❌ Ошибка отправки обновления игры:', error);
				}
			};

			const updateInterval = setInterval(sendGameUpdate, GAME_UPDATE_INTERVAL);

			ws.on('message', async (data) => {
				try {
					const parsed = JSON.parse(data.toString());

					if (parsed.type === 'set-profile' && parsed.data) {
						const pid = Number(parsed.data.profileId);
						if (!Number.isFinite(pid)) {
							sendError('Invalid profileId');
							return;
						}
						ws.profileId = pid;
						sendGameUpdate();
						return;
					}

					const profileId = ws.profileId;
					if (typeof profileId !== 'number') {
						sendError(
							'profileId is required. Connect with /ws?profileId=<id> or send set-profile'
						);
						return;
					}

					if (!this.ensureProfileInMemory(profileId)) {
						sendError('Profile not found (not initialized yet)');
						return;
					}

					if (parsed.type === 'get-game-state') {
						sendGameUpdate();
						return;
					}

					if (parsed.type === 'construct-building' && parsed.data) {
						const { buildingId, location, cellPosition } = parsed.data;
						const result = this.gameService.constructBuilding(
							profileId,
							buildingId,
							location,
							cellPosition
						);

						if (!result.success) {
							sendError(result.error || 'Ошибка строительства');
							return;
						}

						this.broadcastGameUpdate(profileId);
						return;
					}

					if (parsed.type === 'upgrade-building' && parsed.data) {
						const { buildingId } = parsed.data;
						const result = this.gameService.upgradeBuilding(
							profileId,
							buildingId
						);

						if (!result.success) {
							sendError(result.error || 'Ошибка улучшения');
							return;
						}

						this.broadcastGameUpdate(profileId);
						return;
					}

					if (parsed.type === 'complete-building' && parsed.data) {
						const { buildingId } = parsed.data;
						const result = this.gameService.completeBuilding(
							profileId,
							buildingId
						);

						if (!result.success) {
							sendError(result.error || 'Ошибка завершения строительства');
							return;
						}

						this.broadcastGameUpdate(profileId);
						return;
					}

					if (parsed.type === 'delete-building' && parsed.data) {
						const { buildingId } = parsed.data;
						const result = this.gameService.deleteBuilding(
							profileId,
							buildingId
						);

						if (!result.success) {
							sendError(result.error || 'Ошибка удаления здания');
							return;
						}

						this.broadcastGameUpdate(profileId);
						return;
					}

					if (parsed.type === 'update-resource' && parsed.data) {
						const { type, amount } = parsed.data;
						const result = this.gameService.updateResource(
							profileId,
							type,
							amount
						);

						if (!result.success) {
							sendError(result.error || 'Ошибка обновления ресурсов');
							return;
						}

						this.broadcastGameUpdate(profileId);
						return;
					}

					if (parsed.type === 'ping') {
						if (ws.readyState === WebSocket.OPEN) {
							ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
						}
						return;
					}

					if (parsed.type === 'get-buildings-info') {
						const buildingManager =
							this.gameService.getBuildingManager(profileId);
						const availableBuildings =
							buildingManager.getAllBuildingTemplates();
						const playerBuildings = buildingManager.getPlayerBuildings();

						if (ws.readyState === WebSocket.OPEN) {
							ws.send(
								JSON.stringify({
									type: 'buildings-info',
									data: {
										availableBuildings,
										playerBuildings,
										timestamp: Date.now(),
									},
								})
							);
						}
						return;
					}

					sendError('Unknown ws message type');
				} catch (error) {
					console.error('❌ Ошибка обработки WebSocket сообщения:', error);
					sendError('Ошибка обработки запроса');
				}
			});

			setTimeout(() => {
				sendGameUpdate();
				console.log('✅ Отправлено начальное состояние игры');
			}, 100);

			ws.on('close', () => {
				console.log('🔌 WebSocket отключен');
				clearInterval(updateInterval);
			});

			ws.on('error', (error) => {
				console.error('❌ WebSocket ошибка:', error);
				clearInterval(updateInterval);
			});
		});

		console.log('✅ WebSocket сервер запущен');
	}

	private broadcastGameUpdate(profileId: number) {
		if (!this.wss) return;

		const gameState = this.gameService.getGameState(profileId);

		this.wss.clients.forEach((clientBase) => {
			const client = clientBase as WSWithProfile;
			if (client.readyState !== WebSocket.OPEN) return;
			if (client.profileId !== profileId) return;

			client.send(
				JSON.stringify({
					type: 'game-update',
					data: gameState,
					timestamp: Date.now(),
				})
			);
		});
	}

	public start(): http.Server {
		this.server = this.app.listen(this.port, () => {
			console.log(`
╔══════════════════════════════════════════════════════╗
║           🎮 Game Server v2.0 Запущен!               ║
╠══════════════════════════════════════════════════════╣
║ 🚀 Порт: ${this.port}                                	       ║ 
║ 🌐 Режим: ${process.env.NODE_ENV || 'development'}           		       ║
║ 🔗 HTTP API: http://localhost:${this.port}                   ║ 
║ 📡 WebSocket: ws://localhost:${this.port}/ws                 ║
║ 🏥 Health: http://localhost:${this.port}/health              ║
╚══════════════════════════════════════════════════════╝
			`);
		});

		this.setupWebSocket();
		return this.server;
	}

	public getServer(): http.Server | undefined {
		return this.server;
	}

	public async gracefulShutdown(): Promise<void> {
		console.log('\n🛑 Начало graceful shutdown...');

		try {
			if (this.wss) {
				this.wss.clients.forEach((client) => {
					client.close(1001, 'Server shutting down');
				});
				this.wss.close();
				console.log('✅ WebSocket сервер остановлен');
			}

			if (this.server) {
				this.server.close(() => {
					console.log('✅ HTTP сервер закрыт');
					process.exit(0);
				});

				setTimeout(() => {
					console.log('⚠️ Принудительное завершение...');
					process.exit(1);
				}, 5000);
			} else {
				process.exit(0);
			}
		} catch (error) {
			console.error('❌ Ошибка при graceful shutdown:', error);
			process.exit(1);
		}
	}
}

const appInstance = new App();

process.on('SIGTERM', () => {
	console.log('📞 Получен SIGTERM');
	appInstance.gracefulShutdown();
});

process.on('SIGINT', () => {
	console.log('📞 Получен SIGINT (Ctrl+C)');
	appInstance.gracefulShutdown();
});

export default App;

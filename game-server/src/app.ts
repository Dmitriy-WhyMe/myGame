import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { config } from 'dotenv';
import path from 'path';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { GameService } from './services/GameService';
import { BuildingManager } from './core/BuildingManager';
import { ResourceManager } from './core/ResourceManager';
import {
	BuildingLocation,
	PlayerBuilding,
	TypeBuilding,
} from './types/buildings.types';
import { PlayerResources, ResourceType } from './types/resources.types';
import { GameController } from './api/controllers/GameController';

config();

class App {
	public app: express.Application;
	private port: number | string;
	private server?: http.Server;
	private wss?: WebSocketServer;
	private gameController: GameController;
	private gameService: GameService;
	private resourceManager: ResourceManager;
	private buildingManager: BuildingManager;

	constructor() {
		this.app = express();
		this.port = process.env.PORT || 8080;

		// Создаем начальные данные
		const initialBuildings = this.loadInitialBuildings();
		const initialResources = this.loadInitialResources();

		// Инициализация менеджеров с начальными данными
		this.buildingManager = new BuildingManager(initialBuildings);
		this.resourceManager = new ResourceManager(initialResources);

		// Инициализация сервиса и контроллера
		this.gameService = new GameService(initialResources, initialBuildings);
		this.gameController = new GameController(this.gameService);

		this.initializeMiddleware();
		this.initializeRoutes();
		this.initializeErrorHandling();
		this.initializeStaticFiles();
	}

	private loadInitialBuildings(): PlayerBuilding[] {
		return [
			{
				id: 'default-sawmill',
				buildingId: 1, // Лесопилка
				level: 2,
				isConstructing: false,
				location: BuildingLocation.Main,
				cellPosition: 1, // Позиция в центре
				lastCollected: Date.now(),
				type: TypeBuilding.Extraction,
			},
			{
				id: 'default-mine',
				buildingId: 2, // Рудник
				level: 2,
				isConstructing: false,
				location: BuildingLocation.Main,
				cellPosition: 2, // Позиция в центре
				lastCollected: Date.now(),
				type: TypeBuilding.Extraction,
			},
			{
				id: 'township-mine',
				buildingId: 2, // Рудник в поселении
				level: 2,
				isConstructing: false,
				location: BuildingLocation.Township,
				cellPosition: 1, // Позиция в поселении
				lastCollected: Date.now(),
				type: TypeBuilding.Extraction,
			},
			{
				id: 'gold-mine',
				buildingId: 3, // Рудник в поселении
				level: 1,
				isConstructing: false,
				location: BuildingLocation.Township,
				cellPosition: 2, // Позиция в поселении
				lastCollected: Date.now(),
				type: TypeBuilding.Extraction,
			},
		];
	}

	private loadInitialResources(): Partial<PlayerResources> {
		const now = Date.now();

		return {
			[ResourceType.Gold]: {
				count: 10000,
				productionPerHour: 0, // Будет установлено из зданий
				maxCapacity: 50000,
				lastUpdated: now,
			},
			[ResourceType.Wood]: {
				count: 20000,
				productionPerHour: 0,
				maxCapacity: 50000,
				lastUpdated: now,
			},
			[ResourceType.Ore]: {
				count: 30000,
				productionPerHour: 0,
				maxCapacity: 50000,
				lastUpdated: now,
			},
		};
	}

	private initializeMiddleware(): void {
		// Безопасность
		this.app.use(helmet());

		// CORS
		this.app.use(
			cors({
				origin: process.env.CLIENT_URL || 'http://localhost:5173',
				credentials: true,
			})
		);

		// Логирование
		if (process.env.NODE_ENV !== 'production') {
			this.app.use(morgan('dev'));
		}

		// Ограничение частоты запросов
		const limiter = rateLimit({
			windowMs: 15 * 60 * 1000,
			max: 100,
			message: 'Слишком много запросов с этого IP',
		});
		this.app.use('/api/', limiter);

		// Парсинг JSON
		this.app.use(express.json({ limit: '10mb' }));
		this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

		// Сжатие
		this.app.use(compression());

		// Health check
		this.app.get('/health', (req, res) => {
			res.status(200).json({
				status: 'ok',
				timestamp: new Date().toISOString(),
				uptime: process.uptime(),
				services: {
					resourceManager: 'running',
					buildingManager: 'running',
					gameService: 'running',
				},
			});
		});
	}

	private initializeStaticFiles(): void {
		this.app.use(express.static(path.join(__dirname, '../public')));
	}

	private initializeRoutes(): void {
		// Главная страница
		this.app.get('/', (req, res) => {
			res.json({
				message: '🎮 Game Server API с системой зданий',
				version: '2.0.0',
				endpoints: {
					gameState: '/api/game/state',
					constructBuilding: '/api/game/buildings/construct',
					upgradeBuilding: '/api/game/buildings/upgrade',
					deleteBuilding: '/api/game/buildings/delete',
					completeBuilding: '/api/game/buildings/complete',
					moveBuilding: '/api/game/buildings/move',
					updateResource: '/api/game/resources/update',
					health: '/health',
					ws: '/ws',
				},
				features: [
					'Управление ресурсами (дерево, золото, руда)',
					'Система зданий с добычей ресурсов',
					'Real-time обновления через WebSocket',
					'Строительство и улучшение зданий',
					'Позиционирование зданий на ячейках',
				],
				timestamp: new Date().toISOString(),
			});
		});

		// API для игры (все маршруты через GameController)
		this.app.get('/api/game/state', this.gameController.getGameState);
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
		this.app.post('/api/game/buildings/move', this.gameController.moveBuilding);
		this.app.post(
			'/api/game/resources/update',
			this.gameController.updateResources
		);

		// Совместимость со старыми маршрутами
		this.app.get('/api/resources', (req, res) => {
			this.gameController.getGameState(req, res);
		});

		this.app.get('/api/buildings', (req, res) => {
			this.gameController.getGameState(req, res);
		});

		// 404 обработчик
		this.app.use('*', (req, res) => {
			res.status(404).json({
				error: 'Маршрут не найден',
				path: req.originalUrl,
				timestamp: new Date().toISOString(),
				suggestedRoutes: [
					'GET /',
					'GET /api/game/state',
					'POST /api/game/buildings/construct',
					'POST /api/game/resources/update',
					'GET /health',
				],
			});
		});
	}

	private initializeErrorHandling(): void {
		// Глобальный обработчик ошибок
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
		});

		// Интервал отправки обновлений игры
		const GAME_UPDATE_INTERVAL = 1000;

		// Обработка подключений
		this.wss.on('connection', (ws: WebSocket) => {
			console.log('✅ Новое WebSocket подключение');

			// Функция отправки обновленного состояния игры
			const sendGameUpdate = () => {
				try {
					const gameState = this.gameService.getGameState();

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

			// Интервал для автоматических обновлений
			const updateInterval = setInterval(sendGameUpdate, GAME_UPDATE_INTERVAL);

			// Обработка сообщений
			ws.on('message', async (data) => {
				try {
					const message = data.toString();
					const parsed = JSON.parse(message);

					// Обработка запроса состояния игры
					if (parsed.type === 'get-game-state') {
						sendGameUpdate();
						return;
					}

					// Обработка строительства здания
					if (parsed.type === 'construct-building' && parsed.data) {
						const { buildingId, location, cellPosition } = parsed.data;
						const result = this.gameService.constructBuilding(
							buildingId,
							location,
							cellPosition
						);

						if (!result.success) {
							ws.send(
								JSON.stringify({
									type: 'error',
									message: result.error || 'Ошибка строительства',
								})
							);
							return;
						}

						// Отправляем обновление всем клиентам
						this.wss?.clients.forEach((client) => {
							if (client.readyState === WebSocket.OPEN) {
								sendGameUpdate();
							}
						});
						return;
					}

					// Обработка улучшения здания
					if (parsed.type === 'upgrade-building' && parsed.data) {
						const { buildingId } = parsed.data;
						const result = this.gameService.upgradeBuilding(buildingId);

						if (!result.success) {
							ws.send(
								JSON.stringify({
									type: 'error',
									message: result.error || 'Ошибка улучшения',
								})
							);
							return;
						}

						// Отправляем обновление всем клиентам
						this.wss?.clients.forEach((client) => {
							if (client.readyState === WebSocket.OPEN) {
								sendGameUpdate();
							}
						});
						return;
					}

					// Обработка завершения строительства
					if (parsed.type === 'complete-building' && parsed.data) {
						const { buildingId } = parsed.data;
						const result = this.gameService.completeBuilding(buildingId);

						if (!result.success) {
							ws.send(
								JSON.stringify({
									type: 'error',
									message: result.error || 'Ошибка завершения строительства',
								})
							);
							return;
						}

						// Отправляем обновление всем клиентам
						this.wss?.clients.forEach((client) => {
							if (client.readyState === WebSocket.OPEN) {
								sendGameUpdate();
							}
						});
						return;
					}

					// Обработка перемещения здания
					if (parsed.type === 'move-building' && parsed.data) {
						const { buildingId, newCellPosition } = parsed.data;
						const result = this.gameService.moveBuilding(
							buildingId,
							newCellPosition
						);

						if (!result.success) {
							ws.send(
								JSON.stringify({
									type: 'error',
									message: result.error || 'Ошибка перемещения',
								})
							);
							return;
						}

						// Отправляем обновление всем клиентам
						this.wss?.clients.forEach((client) => {
							if (client.readyState === WebSocket.OPEN) {
								sendGameUpdate();
							}
						});
						return;
					}

					// Удаление здания (вне очереди строительства)
					if (parsed.type === 'delete-building' && parsed.data) {
						const { buildingId } = parsed.data;
						const result = this.gameService.deleteBuilding(buildingId);

						if (!result.success) {
							ws.send(
								JSON.stringify({
									type: 'error',
									message: result.error || 'Ошибка удаления здания',
								})
							);
							return;
						}

						// Отправляем обновление всем клиентам
						this.wss?.clients.forEach((client) => {
							if (client.readyState === WebSocket.OPEN) {
								sendGameUpdate();
							}
						});
						return;
					}

					// Обработка обновления ресурса
					if (parsed.type === 'update-resource' && parsed.data) {
						const { type, amount } = parsed.data;
						const result = this.gameService.updateResource(type, amount);

						if (!result.success) {
							ws.send(
								JSON.stringify({
									type: 'error',
									message: result.error || 'Ошибка обновления ресурсов',
								})
							);
							return;
						}

						// Отправляем обновление всем клиентам
						this.wss?.clients.forEach((client) => {
							if (client.readyState === WebSocket.OPEN) {
								sendGameUpdate();
							}
						});
						return;
					}

					// Обработка ping
					if (parsed.type === 'ping') {
						ws.send(
							JSON.stringify({
								type: 'pong',
								timestamp: Date.now(),
							})
						);
						return;
					}

					// Получение информации о зданиях
					if (parsed.type === 'get-buildings-info') {
						const buildingManager = this.gameService.getBuildingManager();
						const availableBuildings =
							buildingManager.getAllBuildingTemplates();
						const playerBuildings = buildingManager.getPlayerBuildings();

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
						return;
					}
				} catch (error) {
					console.error('❌ Ошибка обработки WebSocket сообщения:', error);
					ws.send(
						JSON.stringify({
							type: 'error',
							message: 'Ошибка обработки запроса',
						})
					);
				}
			});

			// Отправляем начальное состояние при подключении
			setTimeout(() => {
				sendGameUpdate();
				console.log('✅ Отправлено начальное состояние игры');
			}, 100);

			// Обработка закрытия
			ws.on('close', () => {
				console.log('🔌 WebSocket отключен');
				clearInterval(updateInterval);
			});

			// Обработка ошибок
			ws.on('error', (error) => {
				console.error('❌ WebSocket ошибка:', error);
				clearInterval(updateInterval);
			});
		});

		console.log('✅ WebSocket сервер запущен');
	}

	public start(): http.Server {
		this.server = this.app.listen(this.port, () => {
			console.log(`
╔══════════════════════════════════════════════════════╗
║           🎮 Game Server v2.0 Запущен!               ║
╠══════════════════════════════════════════════════════╣
║ 🚀 Порт: ${this.port}                                         ║
║ 🌐 Режим: ${process.env.NODE_ENV || 'development'}             ║
║ 🔗 HTTP API: http://localhost:${this.port}                   ║
║ 📡 WebSocket: ws://localhost:${this.port}                   ║
║ 🏥 Health: http://localhost:${this.port}/health           ║
║                                                      ║
║ 📊 Система зданий: АКТИВНА                          ║
║ 💰 Ресурсы: Дерево, Золото, Руда                   ║
║ 🏗️  Здания: Лесопилка, Рудник, Торговая лавка      ║
║ 📍 Поддержка позиционирования: ДА                   ║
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
			// Останавливаем менеджеры
			this.resourceManager.stop();

			// Закрываем WebSocket соединения
			if (this.wss) {
				this.wss.clients.forEach((client) => {
					client.close(1001, 'Server shutting down');
				});
				this.wss.close();
				console.log('✅ WebSocket сервер остановлен');
			}

			// Закрываем HTTP сервер
			if (this.server) {
				this.server.close(() => {
					console.log('✅ HTTP сервер закрыт');
					process.exit(0);
				});

				// Таймаут на принудительное завершение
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

// Обработка сигналов завершения
process.on('SIGTERM', () => {
	console.log('📞 Получен SIGTERM');
	new App().gracefulShutdown();
});

process.on('SIGINT', () => {
	console.log('📞 Получен SIGINT (Ctrl+C)');
	new App().gracefulShutdown();
});

export default App;

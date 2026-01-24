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
import { ResourcesController } from './controllers/ResourcesController';
import { ResourceManager } from './resources/ResourceManager';

// Загрузка переменных окружения
config();

class App {
	public app: express.Application;
	private port: number | string;
	private server?: http.Server;
	private wss?: WebSocketServer;
	private resourcesController: ResourcesController;
	private resourceManager: ResourceManager; // Добавляем ResourceManager

	constructor() {
		this.app = express();
		this.port = process.env.PORT || 8080;
		this.resourcesController = new ResourcesController();
		this.resourceManager = new ResourceManager(); // Инициализируем ResourceManager

		this.initializeMiddleware();
		this.initializeRoutes();
		this.initializeErrorHandling();
		this.initializeStaticFiles();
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
				message: '🎮 Простой Game Server API',
				version: '1.0.0',
				endpoints: {
					resources: '/api/resources',
					forecast: '/api/resources/forecast?type=gold&hours=1',
					health: '/health',
					ws: '/ws',
				},
				timestamp: new Date().toISOString(),
			});
		});

		// API для ресурсов
		this.app.get('/api/resources', this.resourcesController.getAllResources);
		this.app.post(
			'/api/resources/update',
			this.resourcesController.updateResources
		);
		this.app.get(
			'/api/resources/forecast',
			this.resourcesController.getForecast
		);
		this.app.post(
			'/api/resources/collect',
			this.resourcesController.collectAll
		);

		// 404 обработчик
		this.app.use('*', (req, res) => {
			res.status(404).json({
				error: 'Маршрут не найден',
				path: req.originalUrl,
				timestamp: new Date().toISOString(),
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

		// Интервал отправки обновлений ресурсов
		const RESOURCE_UPDATE_INTERVAL = 1000; // Каждую секунду

		// Обработка подключений
		this.wss.on('connection', (ws: WebSocket) => {
			console.log('✅ Новое WebSocket подключение');

			// Функция отправки обновленных ресурсов
			const sendResourceUpdate = () => {
				try {
					const resources = this.resourceManager.getAllResources();
					const formattedResources = {
						wood: {
							count: Math.floor(resources.wood.count),
							productionPerHour: resources.wood.productionPerHour,
							maxCapacity: resources.wood.maxCapacity,
						},
						gold: {
							count: Math.floor(resources.gold.count),
							productionPerHour: resources.gold.productionPerHour,
							maxCapacity: resources.gold.maxCapacity,
						},
						ore: {
							count: Math.floor(resources.ore.count),
							productionPerHour: resources.ore.productionPerHour,
							maxCapacity: resources.ore.maxCapacity,
						},
					};

					// Отправляем обновление
					if (ws.readyState === WebSocket.OPEN) {
						ws.send(
							JSON.stringify({
								type: 'resources-update',
								data: {
									resources: formattedResources,
									timestamp: Date.now(),
								},
							})
						);
					}
				} catch (error) {
					console.error('❌ Ошибка отправки обновления ресурсов:', error);
				}
			};

			// Интервал для автоматических обновлений
			const updateInterval = setInterval(
				sendResourceUpdate,
				RESOURCE_UPDATE_INTERVAL
			);

			// Обработка сообщений
			ws.on('message', async (data) => {
				try {
					const message = data.toString();
					const parsed = JSON.parse(message);

					// Обработка запроса ресурсов
					if (parsed.type === 'get-resources') {
						sendResourceUpdate();
						return;
					}

					// Обработка обновления ресурса
					if (parsed.type === 'update-resource' && parsed.data) {
						const { type, amount } = parsed.data;

						if (!['wood', 'gold', 'ore'].includes(type)) {
							ws.send(
								JSON.stringify({
									type: 'error',
									message: 'Неверный тип ресурса',
								})
							);
							return;
						}

						const success = this.resourceManager.updateResource(type, amount);

						if (success) {
							// Отправляем обновление всем клиентам
							this.wss?.clients.forEach((client) => {
								if (client.readyState === WebSocket.OPEN) {
									sendResourceUpdate();
								}
							});
						} else {
							ws.send(
								JSON.stringify({
									type: 'error',
									message: 'Не удалось обновить ресурсы',
								})
							);
						}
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
				} catch (error) {
					console.error('❌ Ошибка обработки сообщения:', error);
				}
			});

			// Отправляем начальное состояние при подключении
			setTimeout(() => {
				sendResourceUpdate();
				console.log('✅ Отправлены начальные ресурсы');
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
			console.log(`🚀 Сервер запущен на порту ${this.port}`);
			console.log(`🌐 Режим: ${process.env.NODE_ENV || 'development'}`);
			console.log(`🔗 API: http://localhost:${this.port}`);
			console.log(`📡 WebSocket: ws://localhost:${this.port}`);
			console.log(`🏥 Health check: http://localhost:${this.port}/health`);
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
			// Закрываем WebSocket соединения
			if (this.wss) {
				this.wss.clients.forEach((client) => {
					client.close(1001, 'Server shutting down');
				});
				this.wss.close();
			}

			// Закрываем HTTP сервер
			if (this.server) {
				this.server.close(() => {
					console.log('✅ Сервер закрыт');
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

export default App;

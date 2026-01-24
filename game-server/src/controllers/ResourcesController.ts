// controllers/ResourcesController.ts
import { Request, Response } from 'express';
import { ResourceManager } from '../resources/ResourceManager';
import { ResourceType } from '../resources/types';

export class ResourcesController {
	private resourceManager: ResourceManager;

	constructor() {
		this.resourceManager = new ResourceManager();
	}

	// Получить все ресурсы
	public getAllResources = (req: Request, res: Response): any => {
		try {
			const resources = this.resourceManager.getAllResources();

			// Если это вызов из WebSocket, возвращаем просто объект
			if (req.headers['ws-request']) {
				return resources;
			}

			// Иначе возвращаем JSON response
			res.json({
				success: true,
				data: {
					resources,
					timestamp: Date.now(),
				},
			});

			return resources; // Для использования в WebSocket
		} catch (error) {
			console.error('Ошибка при получении ресурсов:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при получении ресурсов',
				});
			}

			return null;
		}
	};

	// Добавить/убрать ресурсы
	public updateResources = (req: Request, res: Response): any => {
		try {
			const { type, amount } = req.body;

			if (!type || amount === undefined || typeof amount !== 'number') {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Неверные параметры запроса',
					});
				}
				return false;
			}

			if (!Object.values(ResourceType).includes(type)) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Неверный тип ресурса',
					});
				}
				return false;
			}

			const success = this.resourceManager.updateResource(type, amount);

			if (!success) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Не удалось обновить ресурсы',
					});
				}
				return false;
			}

			const newResources = this.resourceManager.getAllResources();

			// Если это вызов из WebSocket, возвращаем просто объект
			if (req.headers['ws-request']) {
				return newResources;
			}

			// Иначе возвращаем JSON response
			if (!res.headersSent) {
				res.json({
					success: true,
					data: {
						type,
						amount,
						resources: newResources,
						timestamp: Date.now(),
					},
				});
			}

			return newResources;
		} catch (error) {
			console.error('Ошибка при обновлении ресурсов:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при обновлении ресурсов',
				});
			}

			return null;
		}
	};

	// Получить прогноз производства
	public getForecast = (req: Request, res: Response): void => {
		try {
			const { type, hours } = req.query;
			const hoursNum = parseInt(hours as string) || 1;

			if (
				!type ||
				!Object.values(ResourceType).includes(type as ResourceType)
			) {
				res.status(400).json({
					success: false,
					error: 'Неверный тип ресурса',
				});
				return;
			}

			const forecast = this.resourceManager.getForecast(
				type as ResourceType,
				hoursNum
			);

			res.json({
				success: true,
				data: {
					type,
					hours: hoursNum,
					forecast,
					current: this.resourceManager.getResource(type as ResourceType).count,
					timestamp: Date.now(),
				},
			});
		} catch (error) {
			console.error('Ошибка при получении прогноза:', error);
			res.status(500).json({
				success: false,
				error: 'Ошибка при получении прогноза',
			});
		}
	};

	// Собрать все ресурсы
	public collectAll = (req: Request, res: Response): void => {
		try {
			const resources = this.resourceManager.collectAllResources();

			res.json({
				success: true,
				data: {
					message: 'Ресурсы собраны',
					resources,
					timestamp: Date.now(),
				},
			});
		} catch (error) {
			console.error('Ошибка при сборе ресурсов:', error);
			res.status(500).json({
				success: false,
				error: 'Ошибка при сборе ресурсов',
			});
		}
	};
}

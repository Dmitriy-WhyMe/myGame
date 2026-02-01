import { Request, Response } from 'express';
import { GameService } from '../../services/GameService';
import { BuildingLocation } from '../../types/buildings.types';
import { ResourceType } from '../../types/resources.types';

export class GameController {
	private gameService: GameService;

	constructor(gameService?: GameService) {
		this.gameService = gameService || new GameService();
	}

	// Получить состояние игры
	public getGameState = (req: Request, res: Response): any => {
		try {
			const gameState = this.gameService.getGameState();

			if (req.headers['ws-request']) {
				return gameState;
			}

			res.json({
				success: true,
				data: gameState,
			});

			return gameState;
		} catch (error) {
			console.error('Ошибка при получении состояния игры:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при получении состояния игры',
				});
			}

			return null;
		}
	};

	// Построить здание
	public constructBuilding = (req: Request, res: Response): any => {
		try {
			const { buildingId, location, cellPosition } = req.body;

			if (!buildingId || !location) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Неверные параметры запроса',
					});
				}
				return false;
			}

			if (!Object.values(BuildingLocation).includes(location)) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Неверное местоположение здания',
					});
				}
				return false;
			}

			const result = this.gameService.constructBuilding(
				buildingId,
				location,
				cellPosition
			);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return false;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			if (!res.headersSent) {
				res.json({
					success: true,
					data: result,
				});
			}

			return result;
		} catch (error) {
			console.error('Ошибка при строительстве здания:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при строительстве здания',
				});
			}

			return null;
		}
	};

	// Переместить здание
	public moveBuilding = (req: Request, res: Response): any => {
		try {
			const { buildingId, newCellPosition } = req.body;

			if (!buildingId || !newCellPosition) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Неверные параметры запроса',
					});
				}
				return false;
			}

			const result = this.gameService.moveBuilding(buildingId, newCellPosition);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return false;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			if (!res.headersSent) {
				res.json({
					success: true,
					data: result,
				});
			}

			return result;
		} catch (error) {
			console.error('Ошибка при перемещении здания:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при перемещении здания',
				});
			}

			return null;
		}
	};

	// Улучшить здание
	public upgradeBuilding = (req: Request, res: Response): any => {
		try {
			const { buildingId } = req.body;

			if (!buildingId) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Не указан ID здания',
					});
				}
				return false;
			}

			const result = this.gameService.upgradeBuilding(buildingId);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return false;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			if (!res.headersSent) {
				res.json({
					success: true,
					data: result,
				});
			}

			return result;
		} catch (error) {
			console.error('Ошибка при улучшении здания:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при улучшении здания',
				});
			}

			return null;
		}
	};

	// Удалить здание
	public deleteBuilding = (req: Request, res: Response): any => {
		try {
			const { buildingId } = req.body;

			if (!buildingId) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Не указан ID здания',
					});
				}
				return false;
			}

			const result = this.gameService.deleteBuilding(buildingId);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return false;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			if (!res.headersSent) {
				res.json({
					success: true,
					data: result,
				});
			}

			return result;
		} catch (error) {
			console.error('Ошибка при удалении здания:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при удалении здания',
				});
			}

			return null;
		}
	};

	// Завершить строительство
	public completeBuilding = (req: Request, res: Response): any => {
		try {
			const { buildingId } = req.body;

			if (!buildingId) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Не указан ID здания',
					});
				}
				return false;
			}

			const result = this.gameService.completeBuilding(buildingId);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return false;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			if (!res.headersSent) {
				res.json({
					success: true,
					data: result,
				});
			}

			return result;
		} catch (error) {
			console.error('Ошибка при завершении строительства:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при завершении строительства',
				});
			}

			return null;
		}
	};

	// Обновить ресурсы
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

			const result = this.gameService.updateResource(type, amount);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return false;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			if (!res.headersSent) {
				res.json({
					success: true,
					data: result,
				});
			}

			return result;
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
}

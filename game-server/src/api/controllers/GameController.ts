import { isMonsterDiscovered } from '../../services/MonsterDiscovery';
import { Request, Response } from 'express';
import { GameService } from '../../services/GameService';
import { BuildingLocation } from '../../types/buildings.types';
import { ResourceType } from '../../types/resources.types';
import { MonsterServiceClient } from '../../services/MonsterServiceClient';

export class GameController {
	private gameService: GameService;
	private readonly monsterService = new MonsterServiceClient();

	constructor(gameService: GameService) {
		this.gameService = gameService;
	}

	private getProfileId(req: Request, res: Response): number | null {
		const { profileId } = req.body;

		if (typeof profileId !== 'number') {
			if (!res.headersSent) {
				res.status(400).json({
					success: false,
					error: 'profileId is required',
				});
			}
			return null;
		}

		return profileId;
	}

	// Получить состояние игры
	public getGameState = (req: Request, res: Response): any => {
		try {
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;

			const gameState = this.gameService.getGameState(profileId);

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
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;

			const { buildingId, location, cellPosition } = req.body;

			if (!buildingId || !location) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Неверные параметры запроса',
					});
				}
				return;
			}

			if (!Object.values(BuildingLocation).includes(location)) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Неверное местоположение здания',
					});
				}
				return;
			}

			const result = this.gameService.constructBuilding(
				profileId,
				buildingId,
				location,
				cellPosition
			);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			res.json({
				success: true,
				data: result,
			});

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

	// Улучшить здание
	public upgradeBuilding = (req: Request, res: Response): any => {
		try {
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;

			const { buildingId } = req.body;

			if (!buildingId) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Не указан ID здания',
					});
				}
				return;
			}

			const result = this.gameService.upgradeBuilding(profileId, buildingId);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			res.json({
				success: true,
				data: result,
			});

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
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;

			const { buildingId } = req.body;

			if (!buildingId) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Не указан ID здания',
					});
				}
				return;
			}

			const result = this.gameService.deleteBuilding(profileId, buildingId);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			res.json({
				success: true,
				data: result,
			});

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
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;

			const { buildingId } = req.body;

			if (!buildingId) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Не указан ID здания',
					});
				}
				return;
			}

			const result = this.gameService.completeBuilding(profileId, buildingId);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			res.json({
				success: true,
				data: result,
			});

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
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;

			const { type, amount } = req.body;

			if (!type || typeof amount !== 'number') {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Неверные параметры запроса',
					});
				}
				return;
			}

			if (!Object.values(ResourceType).includes(type)) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'Неверный тип ресурса',
					});
				}
				return;
			}

			const result = this.gameService.updateResource(profileId, type, amount);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			res.json({
				success: true,
				data: result,
			});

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

	public orderResearchers = (req: Request, res: Response): any => {
		try {
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;

			const { buildingId, count } = req.body;

			if (!buildingId || typeof count !== 'number') {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'buildingId и count обязательны',
					});
				}
				return;
			}

			const result = this.gameService.orderResearchers(
				profileId,
				buildingId,
				count
			);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			res.json({
				success: true,
				data: result,
			});

			return result;
		} catch (error) {
			console.error('Ошибка при заказе исследователей:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при заказе исследователей',
				});
			}

			return null;
		}
	};

	public orderSpies = (req: Request, res: Response): any => {
		try {
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;

			const { buildingId, count } = req.body;

			if (!buildingId || typeof count !== 'number') {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'buildingId и count обязательны',
					});
				}
				return;
			}

			const result = this.gameService.orderSpies(profileId, buildingId, count);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			res.json({
				success: true,
				data: result,
			});

			return result;
		} catch (error) {
			console.error('Ошибка при заказе шпионов:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при заказе шпионов',
				});
			}

			return null;
		}
	};

	public orderShadowGuards = (req: Request, res: Response): any => {
			try {
				const profileId = this.getProfileId(req, res);
				if (profileId === null) return;

				const { buildingId, count } = req.body;

				if (!buildingId || typeof count !== 'number') {
					if (!res.headersSent) {
						res.status(400).json({
							success: false,
							error: 'buildingId и count обязательны',
						});
					}
					return;
				}

				const result = this.gameService.orderShadowGuards(
					profileId,
					buildingId,
					count
				);

				if (!result.success) {
					if (!res.headersSent) {
						res.status(400).json(result);
					}
					return;
				}

				if (req.headers['ws-request']) {
					return result;
				}

				res.json({
					success: true,
					data: result,
				});

				return result;
			} catch (error) {
				console.error('Ошибка при заказе теневых стражей:', error);

				if (!res.headersSent) {
					res.status(500).json({
						success: false,
						error: 'Ошибка при заказе теневых стражей',
					});
				}

				return null;
			}
		};

	public orderPorters = (req: Request, res: Response): any => {
			try {
				const profileId = this.getProfileId(req, res);
				if (profileId === null) return;

				const { buildingId, count } = req.body;

				if (!buildingId || typeof count !== 'number') {
					if (!res.headersSent) {
						res.status(400).json({
							success: false,
							error: 'buildingId и count обязательны',
						});
					}
					return;
				}

				const result = this.gameService.orderPorters(
					profileId,
					buildingId,
					count
				);

				if (!result.success) {
					if (!res.headersSent) {
						res.status(400).json(result);
					}
					return;
				}

				if (req.headers['ws-request']) {
					return result;
				}

				res.json({
					success: true,
					data: result,
				});

				return result;
			} catch (error) {
				console.error('Ошибка при заказе носильщиков:', error);

				if (!res.headersSent) {
					res.status(500).json({
						success: false,
						error: 'Ошибка при заказе носильщиков',
					});
				}

				return null;
			}
		};

	public orderWarriors = (req: Request, res: Response): any => {
			try {
				const profileId = this.getProfileId(req, res);
				if (profileId === null) return;

				const { buildingId, count } = req.body;

				if (!buildingId || typeof count !== 'number') {
					if (!res.headersSent) {
						res.status(400).json({
							success: false,
							error: 'buildingId и count обязательны',
						});
					}
					return;
				}

				const result = this.gameService.orderWarriors(
					profileId,
					buildingId,
					count
				);

				if (!result.success) {
					if (!res.headersSent) {
						res.status(400).json(result);
					}
					return;
				}

				if (req.headers['ws-request']) {
					return result;
				}

				res.json({
					success: true,
					data: result,
				});

				return result;
			} catch (error) {
				console.error('Ошибка при заказе воинов:', error);

				if (!res.headersSent) {
					res.status(500).json({
						success: false,
						error: 'Ошибка при заказе воинов',
					});
				}

				return null;
			}
		};

	public orderHorsemen = (req: Request, res: Response): any => {
			try {
				const profileId = this.getProfileId(req, res);
				if (profileId === null) return;

				const { buildingId, count } = req.body;

				if (!buildingId || typeof count !== 'number') {
					if (!res.headersSent) {
						res.status(400).json({
							success: false,
							error: 'buildingId и count обязательны',
						});
					}
					return;
				}

				const result = this.gameService.orderHorsemen(
					profileId,
					buildingId,
					count
				);

				if (!result.success) {
					if (!res.headersSent) {
						res.status(400).json(result);
					}
					return;
				}

				if (req.headers['ws-request']) {
					return result;
				}

				res.json({
					success: true,
					data: result,
				});

				return result;
			} catch (error) {
				console.error('Ошибка при заказе всадников:', error);

				if (!res.headersSent) {
					res.status(500).json({
						success: false,
						error: 'Ошибка при заказе всадников',
					});
				}

				return null;
			}
		};

	public orderArchers = (req: Request, res: Response): any => {
			try {
				const profileId = this.getProfileId(req, res);
				if (profileId === null) return;

				const { buildingId, count } = req.body;

				if (!buildingId || typeof count !== 'number') {
					if (!res.headersSent) {
						res.status(400).json({
							success: false,
							error: 'buildingId и count обязательны',
						});
					}
					return;
				}

				const result = this.gameService.orderArchers(
					profileId,
					buildingId,
					count
				);

				if (!result.success) {
					if (!res.headersSent) {
						res.status(400).json(result);
					}
					return;
				}

				if (req.headers['ws-request']) {
					return result;
				}

				res.json({
					success: true,
					data: result,
				});

				return result;
			} catch (error) {
				console.error('Ошибка при заказе лучников:', error);

				if (!res.headersSent) {
					res.status(500).json({
						success: false,
						error: 'Ошибка при заказе лучников',
					});
				}

				return null;
			}
		};

	public orderFlying = (req: Request, res: Response): any => {
			try {
				const profileId = this.getProfileId(req, res);
				if (profileId === null) return;

				const { buildingId, count } = req.body;

				if (!buildingId || typeof count !== 'number') {
					if (!res.headersSent) {
						res.status(400).json({
							success: false,
							error: 'buildingId и count обязательны',
						});
					}
					return;
				}

				const result = this.gameService.orderFlying(
					profileId,
					buildingId,
					count
				);

				if (!result.success) {
					if (!res.headersSent) {
						res.status(400).json(result);
					}
					return;
				}

				if (req.headers['ws-request']) {
					return result;
				}

				res.json({
					success: true,
					data: result,
				});

				return result;
			} catch (error) {
				console.error('Ошибка при заказе летающих:', error);

				if (!res.headersSent) {
					res.status(500).json({
						success: false,
						error: 'Ошибка при заказе летающих',
					});
				}

				return null;
			}
		};

	public spyPossession = async (req: Request, res: Response): Promise<any> => {
		try {
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;

			const { targetProfileId, targetPossessionId, targetMonsterId, count } = req.body;
			let result: any;

			if (typeof targetMonsterId !== 'undefined') {
				if (!Number.isInteger(targetMonsterId) || targetMonsterId <= 0) {
					res.status(400).json({
						success: false,
						error: 'targetMonsterId должен быть положительным числом',
					});
					return;
				}

				const monsterResult = await this.monsterService.getMonster(targetMonsterId);
				if (!monsterResult.ok) {
					res.status(monsterResult.error.status === 404 ? 404 : 503).json({
						success: false,
						error:
							monsterResult.error.status === 404
								? 'Владение монстров не найдено'
								: 'Сервис монстров временно недоступен',
					});
					return;
				}

				if (!isMonsterDiscovered(this.gameService.getProfile(profileId), monsterResult.data)) {
					res.status(404).json({ success: false, error: 'Владение монстров не найдено' });
					return;
				}
				result = this.gameService.spyMonster(profileId, monsterResult.data, count);
			} else {
				if (
					typeof targetProfileId !== 'number' ||
					typeof targetPossessionId !== 'number'
				) {
					res.status(400).json({
						success: false,
						error: 'targetProfileId и targetPossessionId обязательны',
					});
					return;
				}

				result = this.gameService.spyPossession(
					profileId,
					targetProfileId,
					targetPossessionId,
					count
				);
			}

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			res.json({
				success: true,
				data: result,
			});

			return result;
		} catch (error) {
			console.error('Ошибка при шпионаже:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при шпионаже',
				});
			}

			return null;
		}
	};

	public startBattleMission = async (req: Request, res: Response): Promise<any> => {
		try {
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;
			const { targetProfileId, targetPossessionId, targetMonsterId, units, speedMode } = req.body;
			const result = await this.gameService.startBattleMission(profileId, {
				...(typeof targetMonsterId !== 'undefined'
					? { monsterId: targetMonsterId }
					: { profileId: targetProfileId, possessionId: targetPossessionId }),
			}, units, speedMode);
			if (!result.success) {
				res.status(400).json(result);
				return result;
			}
			if (req.headers['ws-request']) return result;
			res.json({ success: true, data: result });
			return result;
		} catch (error) {
			console.error('Ошибка при атаке:', error);
			if (!res.headersSent) res.status(500).json({ success: false, error: 'Ошибка при атаке' });
			return null;
		}
	};

	public startCellResearch = (req: Request, res: Response): any => {
		try {
			const profileId = this.getProfileId(req, res);
			if (profileId === null) return;

			const { cellKey, speedMode } = req.body;

			if (typeof cellKey !== 'string' || cellKey.length === 0) {
				if (!res.headersSent) {
					res.status(400).json({
						success: false,
						error: 'cellKey is required',
					});
				}
				return;
			}

			const result = this.gameService.startCellResearch(
				profileId,
				cellKey,
				speedMode
			);

			if (!result.success) {
				if (!res.headersSent) {
					res.status(400).json(result);
				}
				return;
			}

			if (req.headers['ws-request']) {
				return result;
			}

			res.json({
				success: true,
				data: result,
			});

			return result;
		} catch (error) {
			console.error('Ошибка при запуске исследования клетки:', error);

			if (!res.headersSent) {
				res.status(500).json({
					success: false,
					error: 'Ошибка при запуске исследования клетки',
				});
			}

			return null;
		}
	};
}

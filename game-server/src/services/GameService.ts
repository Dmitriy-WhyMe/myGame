import { BuildingManager } from '../core/BuildingManager';
import { ResourceManager } from '../core/ResourceManager';
import { BuildingLocation } from '../types/buildings.types';
import { ResourceType } from '../types/resources.types';

export class GameService {
	private buildingManager: BuildingManager;
	private resourceManager: ResourceManager;

	constructor(initialResources?: Partial<any>, initialBuildings?: any[]) {
		this.resourceManager = new ResourceManager(initialResources);
		this.buildingManager = new BuildingManager(initialBuildings);

		this.syncProductionWithBuildings();
	}

	private syncProductionWithBuildings(): void {
		const productions = this.buildingManager.calculateAllProductions();
		this.resourceManager.setProductionRates(productions);
	}

	private flushReadyConstructions(): void {
		this.buildingManager.completeAllReadyBuildings();
		this.syncProductionWithBuildings();
	}

	// Построить новое здание с позицией
	public constructBuilding(
		buildingId: number,
		location: BuildingLocation,
		cellPosition?: number
	): any {
		this.flushReadyConstructions();

		const constructionCost =
			this.buildingManager.getConstructionCost(buildingId);

		if (!constructionCost) {
			return { success: false, error: 'Здание не найдено' };
		}

		// Проверяем достаточно ли ресурсов
		if (!this.resourceManager.hasResourcesForConstruction(constructionCost)) {
			return { success: false, error: 'Недостаточно ресурсов' };
		}

		// Списываем ресурсы
		this.resourceManager.deductResourcesForConstruction(constructionCost);

		// Создаем здание с позицией
		const newBuilding = this.buildingManager.enqueueBuilding(
			buildingId,
			location,
			cellPosition
		);

		if (!newBuilding) {
			// Возвращаем ресурсы если не удалось построить
			Object.entries(constructionCost).forEach(([resourceType, cost]) => {
				if (cost && cost > 0) {
					this.resourceManager.updateResource(
						resourceType as ResourceType,
						cost
					);
				}
			});
			return {
				success: false,
				error: 'Не удалось построить здание (ячейка занята?)',
			};
		}

		// ✅ производство могло измениться после старта стройки/очереди (обычно не надо, но пусть будет консистентно)
		this.syncProductionWithBuildings();

		return {
			success: true,
			building: newBuilding,
			resources: this.resourceManager.getAllResources(),
			buildings: this.buildingManager.getPlayerBuildings(),
		};
	}

	// Улучшить здание
	public upgradeBuilding(buildingId: string): any {
		// ✅ освобождаем слоты, если время уже прошло
		this.flushReadyConstructions();

		// Получаем стоимость улучшения
		const upgradeCost = this.buildingManager.getUpgradeCost(buildingId);

		if (!upgradeCost) {
			return { success: false, error: 'Нельзя улучшить это здание' };
		}

		// Проверяем достаточно ли ресурсов
		if (!this.resourceManager.hasResourcesForConstruction(upgradeCost)) {
			return { success: false, error: 'Недостаточно ресурсов для улучшения' };
		}

		// Списываем ресурсы
		this.resourceManager.deductResourcesForConstruction(upgradeCost);

		// Улучшаем здание
		const success = this.buildingManager.upgradeBuilding(buildingId);

		if (!success) {
			// Возвращаем ресурсы
			Object.entries(upgradeCost).forEach(([resourceType, cost]) => {
				if (cost && cost > 0) {
					this.resourceManager.updateResource(
						resourceType as ResourceType,
						cost
					);
				}
			});
			return { success: false, error: 'Не удалось начать улучшение' };
		}

		return {
			success: true,
			message: 'Улучшение начато',
			resources: this.resourceManager.getAllResources(),
			buildings: this.buildingManager.getPlayerBuildings(),
		};
	}

	// Переместить здание
	public moveBuilding(buildingId: string, newCellPosition: number): any {
		// ✅ на всякий случай тоже чистим (если перемещение зависит от занятости клеток)
		this.flushReadyConstructions();

		const success = this.buildingManager.moveBuilding(
			buildingId,
			newCellPosition
		);

		if (!success) {
			return {
				success: false,
				error: 'Не удалось переместить здание (ячейка занята?)',
			};
		}

		return {
			success: true,
			message: 'Здание перемещено',
			buildings: this.buildingManager.getPlayerBuildings(),
		};
	}

	// Удалить здание (вне очереди строительства)
	public deleteBuilding(buildingId: string): any {
		const building = this.buildingManager.getPlayerBuilding(buildingId);
		if (!building) {
			return { success: false, error: 'Здание не найдено' };
		}

		if (building.isConstructing || building.isQueued) {
			return {
				success: false,
				error:
					'Нельзя удалить здание, которое строится или находится в очереди',
			};
		}

		const success = this.buildingManager.removeBuilding(buildingId);
		if (!success) {
			return { success: false, error: 'Не удалось удалить здание' };
		}

		this.syncProductionWithBuildings();

		return {
			success: true,
			message: 'Здание удалено',
			resources: this.resourceManager.getAllResources(),
			buildings: this.buildingManager.getPlayerBuildings(),
		};
	}

	// Завершить строительство/улучшение
	public completeBuilding(buildingId: string): any {
		// Проверяем готово ли здание к завершению
		if (!this.buildingManager.checkBuildingCompletion(buildingId)) {
			return { success: false, error: 'Здание еще не готово' };
		}

		// Завершаем строительство
		const success = this.buildingManager.completeBuilding(buildingId);

		if (!success) {
			return { success: false, error: 'Не удалось завершить строительство' };
		}

		// Обновляем производство
		this.syncProductionWithBuildings();

		return {
			success: true,
			message: 'Строительство завершено',
			resources: this.resourceManager.getAllResources(),
			buildings: this.buildingManager.getPlayerBuildings(),
		};
	}

	// Обновить ресурсы
	public updateResource(type: ResourceType, amount: number): any {
		const success = this.resourceManager.updateResource(type, amount);

		if (!success) {
			return { success: false, error: 'Не удалось обновить ресурсы' };
		}

		return {
			success: true,
			resources: this.resourceManager.getAllResources(),
		};
	}

	// Геттеры для доступа к менеджерам
	public getResourceManager(): ResourceManager {
		return this.resourceManager;
	}

	public getBuildingManager(): BuildingManager {
		return this.buildingManager;
	}

	// Получить состояние игры
	public getGameState(): any {
		this.buildingManager.completeAllReadyBuildings();
		this.syncProductionWithBuildings();

		return {
			resources: this.resourceManager.getAllResources(),
			buildings: this.buildingManager.getPlayerBuildings(),
			availableBuildings: this.buildingManager.getAllBuildingTemplates(),
			timestamp: Date.now(),
		};
	}
}

import {
	BuildingManager,
	CompletedBuildingInfo,
} from '../core/BuildingManager';
import { ResourceManager } from '../core/ResourceManager';
import { BuildingLocation, TypeBuilding } from '../types/buildings.types';
import { ResourceType } from '../types/resources.types';

export class GameService {
	private buildingManager: BuildingManager;
	private resourceManager: ResourceManager;

	constructor() {
		this.resourceManager = new ResourceManager();
		this.buildingManager = new BuildingManager();

		this.syncProductionWithBuildings();
	}

	private syncProductionWithBuildings(): void {
		const productions = this.buildingManager.calculateAllProductions();
		this.resourceManager.setProductionRates(productions);
	}

	private applyStorageCapacityFromCompleted(
		completed: CompletedBuildingInfo[]
	) {
		if (!completed.length) return;

		for (const info of completed) {
			if (info.type !== TypeBuilding.Municipal) continue;

			const template = this.buildingManager.getBuildingTemplate(
				info.buildingTemplateId
			) as any;

			if (!template?.levels?.length) continue;

			const levelNew = template.levels.find(
				(l: any) => l.level === info.newLevel
			);
			const capNew = levelNew?.capacity;

			if (typeof capNew !== 'number') continue;

			let delta = 0;

			if (info.isNew) {
				// новая постройка склада -> добавляем полную вместимость уровня
				delta = capNew;
			} else if (info.newLevel > info.prevLevel) {
				// апгрейд склада -> добавляем разницу вместимостей
				const levelPrev = template.levels.find(
					(l: any) => l.level === info.prevLevel
				);
				const capPrev = levelPrev?.capacity ?? 0;
				delta = capNew - capPrev;
			}

			if (delta > 0) {
				this.resourceManager.addCapacityAll(delta);
			}
		}
	}

	private flushReadyConstructions(): void {
		const completed = this.buildingManager.completeAllReadyBuildings();
		this.applyStorageCapacityFromCompleted(completed);
		this.syncProductionWithBuildings();
	}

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

		if (!this.resourceManager.hasResourcesForConstruction(constructionCost)) {
			return { success: false, error: 'Недостаточно ресурсов' };
		}

		this.resourceManager.deductResourcesForConstruction(constructionCost);

		const newBuilding = this.buildingManager.enqueueBuilding(
			buildingId,
			location,
			cellPosition
		);

		if (!newBuilding) {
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

		this.syncProductionWithBuildings();

		return {
			success: true,
			building: newBuilding,
			resources: this.resourceManager.getAllResources(),
			buildings: this.buildingManager.getPlayerBuildings(),
		};
	}

	public upgradeBuilding(buildingId: string): any {
		this.flushReadyConstructions();

		const upgradeCost = this.buildingManager.getUpgradeCost(buildingId);

		if (!upgradeCost) {
			return { success: false, error: 'Нельзя улучшить это здание' };
		}

		if (!this.resourceManager.hasResourcesForConstruction(upgradeCost)) {
			return { success: false, error: 'Недостаточно ресурсов для улучшения' };
		}

		this.resourceManager.deductResourcesForConstruction(upgradeCost);

		const success = this.buildingManager.upgradeBuilding(buildingId);

		if (!success) {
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

	public deleteBuilding(buildingId: string): any {
		// добиваем готовые, чтобы состояние было корректным
		this.flushReadyConstructions();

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

		// если удаляем склад — уменьшаем capacityAll, НО ресурсы не трогаем
		if (building.type === TypeBuilding.Municipal) {
			const template = this.buildingManager.getBuildingTemplate(
				building.buildingId
			) as any;

			if (template?.levels?.length) {
				const levelData = template.levels.find(
					(l: any) => l.level === building.level
				);
				const cap = levelData?.capacity;

				if (typeof cap === 'number' && cap > 0) {
					// delta отрицательный, clampCounts=false (важно)
					this.resourceManager.addCapacityAll(-cap);
				}
			}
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

	public completeBuilding(buildingId: string): any {
		if (!this.buildingManager.checkBuildingCompletion(buildingId)) {
			return { success: false, error: 'Здание еще не готово' };
		}

		const info = this.buildingManager.completeBuilding(buildingId);

		if (!info) {
			return { success: false, error: 'Не удалось завершить строительство' };
		}

		// вместимость склада может измениться при постройке/апгрейде
		this.applyStorageCapacityFromCompleted([info]);

		this.syncProductionWithBuildings();

		return {
			success: true,
			message: 'Строительство завершено',
			resources: this.resourceManager.getAllResources(),
			buildings: this.buildingManager.getPlayerBuildings(),
		};
	}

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

	public getResourceManager(): ResourceManager {
		return this.resourceManager;
	}

	public getBuildingManager(): BuildingManager {
		return this.buildingManager;
	}

	public getGameState(): any {
		const completed = this.buildingManager.completeAllReadyBuildings();
		this.applyStorageCapacityFromCompleted(completed);
		this.syncProductionWithBuildings();

		return {
			resources: this.resourceManager.getAllResources(),
			buildings: this.buildingManager.getPlayerBuildings(),
			availableBuildings: this.buildingManager.getAllBuildingTemplates(),
			timestamp: Date.now(),
		};
	}
}

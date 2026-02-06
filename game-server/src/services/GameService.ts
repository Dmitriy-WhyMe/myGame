import {
	BuildingManager,
	CompletedBuildingInfo,
} from '../core/BuildingManager';
import { PopulationManager } from '../core/PopulationManager';
import { ResourceManager } from '../core/ResourceManager';
import { BuildingLocation, TypeBuilding } from '../types/buildings.types';
import { ResourceType } from '../types/resources.types';

export class GameService {
	private buildingManager: BuildingManager;
	private resourceManager: ResourceManager;
	private populationManager: PopulationManager;

	constructor() {
		this.resourceManager = new ResourceManager();
		this.populationManager = new PopulationManager();

		this.buildingManager = new BuildingManager(undefined, {
			canStartConstruction: (cost) => {
				this.resourceManager.getAllResources();

				const okResources =
					this.resourceManager.hasResourcesForConstruction(cost);
				const okPeople = this.populationManager.hasPeopleForConstruction(
					cost.population
				);
				return okResources && okPeople;
			},
			onConstructionStart: (cost) => {
				this.resourceManager.deductResourcesForConstruction(cost);
				this.populationManager.deductPeopleForConstruction(cost.population);
			},
		});

		this.syncProductionWithBuildings();
	}

	private syncProductionWithBuildings(): void {
		const productions = this.buildingManager.calculateAllProductions();
		this.resourceManager.setProductionRates(productions);

		this.populationManager.syncWithBuildings(
			this.buildingManager.getPlayerBuildings(),
			(id) => this.buildingManager.getBuildingTemplate(id)
		);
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
				delta = capNew;
			} else if (info.newLevel > info.prevLevel) {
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
		this.buildingManager.processQueue();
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

		const newBuilding = this.buildingManager.enqueueBuilding(
			buildingId,
			location,
			cellPosition
		);

		if (!newBuilding) {
			return {
				success: false,
				error: 'Не удалось построить здание (ячейка занята?)',
			};
		}

		this.syncProductionWithBuildings();
		this.buildingManager.processQueue();

		return {
			success: true,
			building: newBuilding,
			resources: this.resourceManager.getAllResources(),
			people: this.populationManager.getPeople(),
			buildings: this.buildingManager.getPlayerBuildings(),
		};
	}

	public upgradeBuilding(buildingId: string): any {
		this.flushReadyConstructions();

		const upgradeCost = this.buildingManager.getUpgradeCost(buildingId);

		if (!upgradeCost) {
			return { success: false, error: 'Нельзя улучшить это здание' };
		}

		const success = this.buildingManager.upgradeBuilding(buildingId);

		if (!success) {
			return { success: false, error: 'Не удалось начать улучшение' };
		}

		// пнём очередь, вдруг сразу хватает ресурсов
		this.buildingManager.processQueue();

		return {
			success: true,
			message: 'Улучшение поставлено в очередь',
			resources: this.resourceManager.getAllResources(),
			people: this.populationManager.getPeople(),
			buildings: this.buildingManager.getPlayerBuildings(),
		};
	}

	public deleteBuilding(buildingId: string): any {
		this.flushReadyConstructions();

		const building = this.buildingManager.getPlayerBuilding(buildingId);
		if (!building) {
			return { success: false, error: 'Здание не найдено' };
		}

		if (building.isConstructing || building.isQueued) {
			const res = this.buildingManager.cancelBuilding(buildingId);
			if (!res.ok) return { success: false, error: 'Не удалось отменить' };

			this.syncProductionWithBuildings();
			this.buildingManager.processQueue();

			return {
				success: true,
				message: res.removed ? 'Строительство отменено' : 'Улучшение отменено',
				resources: this.resourceManager.getAllResources(),
				people: this.populationManager.getPeople(),
				buildings: this.buildingManager.getPlayerBuildings(),
			};
		}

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
			people: this.populationManager.getPeople(),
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

		this.applyStorageCapacityFromCompleted([info]);
		this.syncProductionWithBuildings();
		this.buildingManager.processQueue();

		return {
			success: true,
			message: 'Строительство завершено',
			resources: this.resourceManager.getAllResources(),
			people: this.populationManager.getPeople(),
			buildings: this.buildingManager.getPlayerBuildings(),
		};
	}

	public updateResource(type: ResourceType, amount: number): any {
		const success = this.resourceManager.updateResource(type, amount);

		if (!success) {
			return { success: false, error: 'Не удалось обновить ресурсы' };
		}

		this.buildingManager.processQueue();

		return {
			success: true,
			resources: this.resourceManager.getAllResources(),
			people: this.populationManager.getPeople(),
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
		this.resourceManager.getAllResources();
		this.buildingManager.processQueue();

		return {
			resources: this.resourceManager.getAllResources(),
			people: this.populationManager.getPeople(),
			buildings: this.buildingManager.getPlayerBuildings(),
			availableBuildings: this.buildingManager.getAllBuildingTemplates(),
			timestamp: Date.now(),
		};
	}
}

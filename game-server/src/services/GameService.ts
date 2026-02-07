import {
	BuildingManager,
	CompletedBuildingInfo,
} from '../core/BuildingManager';
import { PopulationManager } from '../core/PopulationManager';
import { ResourceManager } from '../core/ResourceManager';
import {
	BuildingLocation,
	PlayerBuilding,
	TypeBuilding,
} from '../types/buildings.types';
import { playerProfile } from '../types/playerProfile.types';
import { ResourceType } from '../types/resources.types';
import { MainBuilding } from '../data/buildings';

interface PlayerGameContext {
	profile: playerProfile;
	buildingManager: BuildingManager;
	resourceManager: ResourceManager;
	populationManager: PopulationManager;
	mainBuildingCapacityApplied: number;
}

const MAIN_BUILDING_TEMPLATE_ID = 0;
const MAIN_BUILDING_PLAYER_ID = 'main_building';

export class GameService {
	private profiles: Map<number, PlayerGameContext> = new Map();

	public createProfile(profile: playerProfile): void {
		if (this.profiles.has(profile.id)) return;

		const resourceManager = new ResourceManager();
		const populationManager = new PopulationManager();

		const initialMainLevel =
			profile.possessions?.[0]?.mainBuildingLvl &&
			profile.possessions[0].mainBuildingLvl > 0
				? profile.possessions[0].mainBuildingLvl
				: 1;

		const mainBuilding: PlayerBuilding = {
			id: MAIN_BUILDING_PLAYER_ID,
			buildingId: MAIN_BUILDING_TEMPLATE_ID,
			level: initialMainLevel,
			isConstructing: false,
			isQueued: false,
			location: BuildingLocation.Main,
			cellPosition: 0,
			type: TypeBuilding.null,
			lastCollected: Date.now(),
			isNew: false,
		};

		const buildingManager = new BuildingManager([mainBuilding], {
			canStartConstruction: (cost) => {
				resourceManager.getAllResources();

				const okResources = resourceManager.hasResourcesForConstruction(cost);
				const okPeople = populationManager.hasPeopleForConstruction(
					cost.population
				);
				return okResources && okPeople;
			},
			onConstructionStart: (cost) => {
				resourceManager.deductResourcesForConstruction(cost);
				populationManager.deductPeopleForConstruction(cost.population);
			},
		});

		const ctx: PlayerGameContext = {
			profile,
			resourceManager,
			populationManager,
			buildingManager,
			mainBuildingCapacityApplied: 0,
		};

		this.applyMainBuildingBonusesAbsolute(ctx, initialMainLevel);

		this.profiles.set(profile.id, ctx);
		this.syncProductionWithBuildings(ctx);
	}

	public getProfile(profileId: number): playerProfile | undefined {
		return this.profiles.get(profileId)?.profile;
	}

	public removeProfile(profileId: number): void {
		this.profiles.delete(profileId);
	}

	private getContext(profileId: number): PlayerGameContext {
		const ctx = this.profiles.get(profileId);
		if (!ctx) throw new Error(`Profile ${profileId} not found`);
		return ctx;
	}

	private getMainLevelData(level: number) {
		return MainBuilding.levels.find((l) => l.level === level);
	}

	private applyMainBuildingBonusesAbsolute(
		ctx: PlayerGameContext,
		level: number
	): void {
		const levelData = this.getMainLevelData(level);
		if (!levelData) return;

		const nextCapacity = Math.max(0, levelData.capacity || 0);
		const delta = nextCapacity - ctx.mainBuildingCapacityApplied;

		if (delta !== 0) {
			ctx.resourceManager.addCapacityAll(delta);
			ctx.mainBuildingCapacityApplied = nextCapacity;
		}

		ctx.populationManager.setMainBuildingBonuses(
			levelData.accommodatesPeople,
			levelData.populationGrowth
		);
	}

	private syncProductionWithBuildings(ctx: PlayerGameContext): void {
		const productions = ctx.buildingManager.calculateAllProductions();
		ctx.resourceManager.setProductionRates(productions);

		ctx.populationManager.syncWithBuildings(
			ctx.buildingManager.getPlayerBuildings(),
			(id) => ctx.buildingManager.getBuildingTemplate(id)
		);
	}

	private applyStorageCapacityFromCompleted(
		ctx: PlayerGameContext,
		completed: CompletedBuildingInfo[]
	) {
		if (!completed.length) return;

		for (const info of completed) {
			if (info.type !== TypeBuilding.Municipal) continue;

			const template = ctx.buildingManager.getBuildingTemplate(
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

			if (delta > 0) ctx.resourceManager.addCapacityAll(delta);
		}
	}

	private applyMainBuildingFromCompleted(
		ctx: PlayerGameContext,
		completed: CompletedBuildingInfo[]
	): void {
		const mainCompleted = completed.find(
			(c) =>
				c.buildingTemplateId === MAIN_BUILDING_TEMPLATE_ID &&
				c.id === MAIN_BUILDING_PLAYER_ID
		);
		if (!mainCompleted) return;

		if (ctx.profile.possessions?.[0]) {
			ctx.profile.possessions[0].mainBuildingLvl = mainCompleted.newLevel;
		}

		this.applyMainBuildingBonusesAbsolute(ctx, mainCompleted.newLevel);
	}

	private flushReadyConstructions(ctx: PlayerGameContext): void {
		const completed = ctx.buildingManager.completeAllReadyBuildings();
		this.applyStorageCapacityFromCompleted(ctx, completed);
		this.applyMainBuildingFromCompleted(ctx, completed);
		this.syncProductionWithBuildings(ctx);
		ctx.buildingManager.processQueue();
	}

	private upgradeMainBuilding(ctx: PlayerGameContext): any {
		this.flushReadyConstructions(ctx);

		const upgradeCost = ctx.buildingManager.getUpgradeCost(
			MAIN_BUILDING_PLAYER_ID
		);
		if (!upgradeCost) {
			return { success: false, error: 'Нельзя улучшить центральное здание' };
		}

		const success = ctx.buildingManager.upgradeBuilding(
			MAIN_BUILDING_PLAYER_ID
		);
		if (!success) {
			return {
				success: false,
				error: 'Не удалось начать улучшение центрального здания',
			};
		}

		ctx.buildingManager.processQueue();

		return {
			success: true,
			message: 'Улучшение центрального здания поставлено в очередь',
			mainBuildingLvl: ctx.profile.possessions?.[0]?.mainBuildingLvl ?? 1,
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
		};
	}

	public constructBuilding(
		profileId: number,
		buildingId: number,
		location: BuildingLocation,
		cellPosition?: number
	): any {
		const ctx = this.getContext(profileId);

		if (buildingId === MAIN_BUILDING_TEMPLATE_ID) {
			return { success: false, error: 'Центральное здание нельзя строить' };
		}

		this.flushReadyConstructions(ctx);

		const constructionCost =
			ctx.buildingManager.getConstructionCost(buildingId);
		if (!constructionCost)
			return { success: false, error: 'Здание не найдено' };

		const newBuilding = ctx.buildingManager.enqueueBuilding(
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

		this.syncProductionWithBuildings(ctx);
		ctx.buildingManager.processQueue();

		return {
			success: true,
			building: newBuilding,
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
		};
	}

	public upgradeBuilding(profileId: number, buildingId: string): any {
		const ctx = this.getContext(profileId);

		if (buildingId === MAIN_BUILDING_PLAYER_ID) {
			return this.upgradeMainBuilding(ctx);
		}

		this.flushReadyConstructions(ctx);

		const upgradeCost = ctx.buildingManager.getUpgradeCost(buildingId);
		if (!upgradeCost)
			return { success: false, error: 'Нельзя улучшить это здание' };

		const success = ctx.buildingManager.upgradeBuilding(buildingId);
		if (!success)
			return { success: false, error: 'Не удалось начать улучшение' };

		ctx.buildingManager.processQueue();

		return {
			success: true,
			message: 'Улучшение поставлено в очередь',
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
		};
	}

	public deleteBuilding(profileId: number, buildingId: string): any {
		const ctx = this.getContext(profileId);

		// Для центрального здания единственное действие — "Улучшить"
		if (buildingId === MAIN_BUILDING_PLAYER_ID) {
			return {
				success: false,
				error: 'Центральное здание нельзя удалить/отменить',
			};
		}

		this.flushReadyConstructions(ctx);

		const building = ctx.buildingManager.getPlayerBuilding(buildingId);
		if (!building) return { success: false, error: 'Здание не найдено' };

		if (building.isConstructing || building.isQueued) {
			const res = ctx.buildingManager.cancelBuilding(buildingId);
			if (!res.ok) return { success: false, error: 'Не удалось отменить' };

			this.syncProductionWithBuildings(ctx);
			ctx.buildingManager.processQueue();

			return {
				success: true,
				message: res.removed ? 'Строительство отменено' : 'Улучшение отменено',
				resources: ctx.resourceManager.getAllResources(),
				people: ctx.populationManager.getPeople(),
				buildings: ctx.buildingManager.getPlayerBuildings(),
			};
		}

		if (building.type === TypeBuilding.Municipal) {
			const template = ctx.buildingManager.getBuildingTemplate(
				building.buildingId
			) as any;
			if (template?.levels?.length) {
				const levelData = template.levels.find(
					(l: any) => l.level === building.level
				);
				const cap = levelData?.capacity;
				if (typeof cap === 'number' && cap > 0) {
					ctx.resourceManager.addCapacityAll(-cap);
				}
			}
		}

		const success = ctx.buildingManager.removeBuilding(buildingId);
		if (!success) return { success: false, error: 'Не удалось удалить здание' };

		this.syncProductionWithBuildings(ctx);

		return {
			success: true,
			message: 'Здание удалено',
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
		};
	}

	public completeBuilding(profileId: number, buildingId: string): any {
		const ctx = this.getContext(profileId);

		if (!ctx.buildingManager.checkBuildingCompletion(buildingId)) {
			return { success: false, error: 'Здание еще не готово' };
		}

		const info = ctx.buildingManager.completeBuilding(buildingId);
		if (!info)
			return { success: false, error: 'Не удалось завершить строительство' };

		this.applyStorageCapacityFromCompleted(ctx, [info]);
		this.applyMainBuildingFromCompleted(ctx, [info]);
		this.syncProductionWithBuildings(ctx);
		ctx.buildingManager.processQueue();

		return {
			success: true,
			message: 'Строительство завершено',
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
		};
	}

	public updateResource(
		profileId: number,
		type: ResourceType,
		amount: number
	): any {
		const ctx = this.getContext(profileId);

		const success = ctx.resourceManager.updateResource(type, amount);
		if (!success)
			return { success: false, error: 'Не удалось обновить ресурсы' };

		ctx.buildingManager.processQueue();

		return {
			success: true,
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
		};
	}

	public getResourceManager(profileId: number): ResourceManager {
		return this.getContext(profileId).resourceManager;
	}

	public getBuildingManager(profileId: number): BuildingManager {
		return this.getContext(profileId).buildingManager;
	}

	public getGameState(profileId: number): any {
		const ctx = this.getContext(profileId);

		const completed = ctx.buildingManager.completeAllReadyBuildings();
		this.applyStorageCapacityFromCompleted(ctx, completed);
		this.applyMainBuildingFromCompleted(ctx, completed);

		const currentMainLvl = ctx.profile.possessions?.[0]?.mainBuildingLvl ?? 1;
		this.applyMainBuildingBonusesAbsolute(ctx, currentMainLvl);

		this.syncProductionWithBuildings(ctx);
		ctx.resourceManager.getAllResources();
		ctx.buildingManager.processQueue();

		return {
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
			mainBuildingLvl: currentMainLvl,
			availableBuildings: ctx.buildingManager.getAllBuildingTemplates(),
			timestamp: Date.now(),
		};
	}
}

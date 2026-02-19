import { BuildingLocation, BuildingType } from '../types/buildings.types';
import { ProfileService } from './ProfileService';

export class BuildingService {
	constructor(private readonly profiles: ProfileService) {}

	public constructBuilding(
		profileId: number,
		buildingId: number,
		location: BuildingLocation,
		cellPosition?: number
	): any {
		const ctx = this.profiles.getContext(profileId);
		const { MAIN_BUILDING_TEMPLATE_ID } = this.profiles._internal;

		if (buildingId === MAIN_BUILDING_TEMPLATE_ID) {
			return { success: false, error: 'Центральное здание нельзя строить' };
		}

		this.profiles._internal.flushReadyConstructionsCtx(ctx);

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

		this.profiles._internal.syncProductionWithBuildings(ctx);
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
		const ctx = this.profiles.getContext(profileId);
		const { MAIN_BUILDING_PLAYER_ID } = this.profiles._internal;

		if (buildingId === MAIN_BUILDING_PLAYER_ID) {
			return this.upgradeMainBuildingCtx(ctx);
		}

		this.profiles._internal.flushReadyConstructionsCtx(ctx);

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
		const ctx = this.profiles.getContext(profileId);
		const { MAIN_BUILDING_PLAYER_ID } = this.profiles._internal;

		if (buildingId === MAIN_BUILDING_PLAYER_ID) {
			return {
				success: false,
				error: 'Центральное здание нельзя удалить/отменить',
			};
		}

		this.profiles._internal.flushReadyConstructionsCtx(ctx);

		const building = ctx.buildingManager.getPlayerBuilding(buildingId);
		if (!building) return { success: false, error: 'Здание не найдено' };

		if (building.isConstructing || building.isQueued) {
			const res = ctx.buildingManager.cancelBuilding(buildingId);
			if (!res.ok) return { success: false, error: 'Не удалось отменить' };

			this.profiles._internal.syncProductionWithBuildings(ctx);
			ctx.buildingManager.processQueue();

			return {
				success: true,
				message: res.removed ? 'Строительство отменено' : 'Улучшение отменено',
				resources: ctx.resourceManager.getAllResources(),
				people: ctx.populationManager.getPeople(),
				buildings: ctx.buildingManager.getPlayerBuildings(),
			};
		}

		// если удаляем Municipal со storage capacity — откатываем capacityAll
		if (building.type === BuildingType.Municipal) {
			const template = ctx.buildingManager.getBuildingTemplate(
				building.buildingId
			);
			if (template && template.type === BuildingType.Municipal) {
				const levelData = template.levels.find(
					(l) => l.level === building.level
				);
				const cap = levelData?.capacity;
				if (typeof cap === 'number' && cap !== 0)
					ctx.resourceManager.addCapacityAll(-cap);
			}
		}

		const success = ctx.buildingManager.removeBuilding(buildingId);
		if (!success) return { success: false, error: 'Не удалось удалить здание' };

		this.profiles._internal.syncProductionWithBuildings(ctx);

		return {
			success: true,
			message: 'Здание удалено',
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
		};
	}

	public completeBuilding(profileId: number, buildingId: string): any {
		const ctx = this.profiles.getContext(profileId);

		if (!ctx.buildingManager.checkBuildingCompletion(buildingId)) {
			return { success: false, error: 'Здание еще не готово' };
		}

		const info = ctx.buildingManager.completeBuilding(buildingId);
		if (!info)
			return { success: false, error: 'Не удалось завершить строительство' };

		this.profiles._internal.applyStorageCapacityFromCompleted(ctx, [info]);
		this.profiles._internal.applyMainBuildingFromCompleted(ctx, [info]);
		this.profiles._internal.syncProductionWithBuildings(ctx);
		ctx.buildingManager.processQueue();

		return {
			success: true,
			message: 'Строительство завершено',
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
		};
	}

	public getBuildingsInfo(profileId: number) {
		const ctx = this.profiles.getContext(profileId);
		return {
			availableBuildings: ctx.buildingManager.getAllBuildingTemplates(),
			playerBuildings: ctx.buildingManager.getPlayerBuildings(),
		};
	}

	// ===== private =====

	private upgradeMainBuildingCtx(ctx: any): any {
		// any тут только чтобы не тянуть типы ctx, можно заменить на PlayerGameContext
		this.profiles._internal.flushReadyConstructionsCtx(ctx);

		const { MAIN_BUILDING_PLAYER_ID } = this.profiles._internal;

		const upgradeCost = ctx.buildingManager.getUpgradeCost(
			MAIN_BUILDING_PLAYER_ID
		);
		if (!upgradeCost)
			return { success: false, error: 'Нельзя улучшить центральное здание' };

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
}

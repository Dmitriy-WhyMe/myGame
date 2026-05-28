import { BuildingLocation, BuildingType } from '../types/buildings.types';
import { getResearchersConfig } from '../config/researchers/loader';
import {
	hasCitySettlementConstruction,
	hasSpecialResearchConstruction,
	hasSpecialShadowGuardConstruction,
	hasSpecialSpyGuildConstruction,
} from '../config/science';
import { ResourceType } from '../types/resources.types';
import { ProfileService } from './ProfileService';

export class BuildingService {
	private static readonly RESEARCHER_GOLD_COST = 1000;
	private static readonly RESEARCHER_PEOPLE_COST = 100;
	private static readonly SPY_GOLD_COST = 1000;
	private static readonly SPY_PEOPLE_COST = 100;
	private static readonly SHADOW_GUARD_GOLD_COST = 1000;
	private static readonly SHADOW_GUARD_PEOPLE_COST = 100;
	private static readonly SPY_GUILD_BUILDING_ID = 8;
	private static readonly SHADOW_GUARD_BUILDING_ID = 9;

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

		if (
			location === BuildingLocation.Township &&
			!hasCitySettlementConstruction(
				ctx.scienceManager.getCompletedScienceLevels()
			)
		) {
			return {
				success: false,
				error: 'Строительство в посёлках доступно после изучения науки "Освоение посёлков"',
			};
		}

		this.profiles._internal.flushReadyConstructionsCtx(ctx);

		const constructionCost =
			ctx.buildingManager.getConstructionCost(buildingId);
		if (!constructionCost)
			return { success: false, error: 'Здание не найдено' };

		const buildingTemplate = ctx.buildingManager.getBuildingTemplate(buildingId);
		if (
			buildingTemplate?.type === BuildingType.Special &&
			buildingTemplate.id === BuildingService.SPY_GUILD_BUILDING_ID &&
			!hasSpecialSpyGuildConstruction(
				ctx.scienceManager.getCompletedScienceLevels()
			)
		) {
			return {
				success: false,
				error: 'Строительство шпионской гильдии доступно после изучения науки "Шпионская гильдия"',
			};
		}

		if (
			buildingTemplate?.type === BuildingType.Special &&
			buildingTemplate.id === BuildingService.SHADOW_GUARD_BUILDING_ID &&
			!hasSpecialShadowGuardConstruction(
				ctx.scienceManager.getCompletedScienceLevels()
			)
		) {
			return {
				success: false,
				error: 'Строительство штаба Теневой стражи доступно после изучения науки "Теневая стража"',
			};
		}

		if (
			buildingTemplate?.type === BuildingType.Special &&
			buildingTemplate.id !== BuildingService.SPY_GUILD_BUILDING_ID &&
			buildingTemplate.id !== BuildingService.SHADOW_GUARD_BUILDING_ID &&
			!hasSpecialResearchConstruction(
				ctx.scienceManager.getCompletedScienceLevels()
			)
		) {
			return {
				success: false,
				error: 'Строительство исследовательского корпуса доступно после изучения науки "Первые исследователи"',
			};
		}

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
		this.profiles._internal.persistContext(ctx);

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
		this.profiles._internal.persistContext(ctx);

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
			this.profiles._internal.persistContext(ctx);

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
		this.profiles._internal.persistContext(ctx);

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
		this.profiles._internal.persistContext(ctx);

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

	public orderResearchers(
		profileId: number,
		buildingId: string,
		count: number
	): any {
		const ctx = this.profiles.getContext(profileId);

		if (!Number.isInteger(count) || count <= 0) {
			return { success: false, error: 'Количество исследователей должно быть > 0' };
		}

		const playerBuilding = ctx.buildingManager.getPlayerBuilding(buildingId);
		if (!playerBuilding) {
			return { success: false, error: 'Здание не найдено' };
		}

		const template = ctx.buildingManager.getBuildingTemplate(playerBuilding.buildingId);
		if (
			!template ||
			template.type !== BuildingType.Special ||
			!template.levels.some((level) => typeof level.numberResearchers === 'number')
		) {
			return {
				success: false,
				error: 'Заказ исследователей доступен только в исследовательском корпусе',
			};
		}

		const goldCost = count * BuildingService.RESEARCHER_GOLD_COST;
		const peopleCost = count * BuildingService.RESEARCHER_PEOPLE_COST;
		const currentGold = ctx.resourceManager.getResource(ResourceType.Gold).count;
		const freePeople = ctx.populationManager.getFreePeople();

		if (currentGold < goldCost) {
			return { success: false, error: 'Недостаточно золота' };
		}

		if (freePeople < peopleCost) {
			return { success: false, error: 'Недостаточно свободного населения' };
		}

		const tookGold = ctx.resourceManager.updateResource(ResourceType.Gold, -goldCost);
		if (!tookGold) {
			return { success: false, error: 'Недостаточно золота' };
		}

		const tookPeople = ctx.populationManager.updatePeople(-peopleCost);
		if (!tookPeople) {
			ctx.resourceManager.updateResource(ResourceType.Gold, goldCost);
			return { success: false, error: 'Недостаточно свободного населения' };
		}

		const activePossessionId =
			ctx.profile.possessions?.find((p) => p.active)?.id ??
			ctx.profile.possessions?.[0]?.id ??
			getResearchersConfig().cityId;

		const cfg = getResearchersConfig();
		const result = ctx.buildingManager.addResearchersToBuilding(buildingId, count, {
			cityId: activePossessionId,
			timeMultiplier: cfg.timeMultiplier,
			deathMultiplier: cfg.deathMultiplier,
		});

		if (!result.success) {
			ctx.resourceManager.updateResource(ResourceType.Gold, goldCost);
			ctx.populationManager.updatePeople(peopleCost);
			return result;
		}

		this.profiles._internal.persistContext(ctx);

		return {
			success: true,
			building: result.building,
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
		};
	}

	public orderSpies(profileId: number, buildingId: string, count: number): any {
		const ctx = this.profiles.getContext(profileId);

		if (!Number.isInteger(count) || count <= 0) {
			return { success: false, error: 'Количество шпионов должно быть > 0' };
		}

		const playerBuilding = ctx.buildingManager.getPlayerBuilding(buildingId);
		if (!playerBuilding) {
			return { success: false, error: 'Здание не найдено' };
		}

		const template = ctx.buildingManager.getBuildingTemplate(
			playerBuilding.buildingId
		);
		if (
			!template ||
			template.type !== BuildingType.Special ||
			template.id !== BuildingService.SPY_GUILD_BUILDING_ID
		) {
			return {
				success: false,
				error: 'Заказ шпионов доступен только в шпионской гильдии',
			};
		}

		const goldCost = count * BuildingService.SPY_GOLD_COST;
		const peopleCost = count * BuildingService.SPY_PEOPLE_COST;
		const currentGold = ctx.resourceManager.getResource(ResourceType.Gold).count;
		const freePeople = ctx.populationManager.getFreePeople();

		if (currentGold < goldCost) {
			return { success: false, error: 'Недостаточно золота' };
		}

		if (freePeople < peopleCost) {
			return { success: false, error: 'Недостаточно свободного населения' };
		}

		const tookGold = ctx.resourceManager.updateResource(ResourceType.Gold, -goldCost);
		if (!tookGold) {
			return { success: false, error: 'Недостаточно золота' };
		}

		const tookPeople = ctx.populationManager.updatePeople(-peopleCost);
		if (!tookPeople) {
			ctx.resourceManager.updateResource(ResourceType.Gold, goldCost);
			return { success: false, error: 'Недостаточно свободного населения' };
		}

		const result = ctx.buildingManager.addSpiesToBuilding(buildingId, count);

		if (!result.success) {
			ctx.resourceManager.updateResource(ResourceType.Gold, goldCost);
			ctx.populationManager.updatePeople(peopleCost);
			return result;
		}

		this.profiles._internal.persistContext(ctx);

		return {
			success: true,
			building: result.building,
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
		};
	}

	public orderShadowGuards(
		profileId: number,
		buildingId: string,
		count: number
	): any {
		const ctx = this.profiles.getContext(profileId);

		if (!Number.isInteger(count) || count <= 0) {
			return { success: false, error: 'Количество теневых стражей должно быть > 0' };
		}

		const playerBuilding = ctx.buildingManager.getPlayerBuilding(buildingId);
		if (!playerBuilding) {
			return { success: false, error: 'Здание не найдено' };
		}

		const template = ctx.buildingManager.getBuildingTemplate(
			playerBuilding.buildingId
		);
		if (
			!template ||
			template.type !== BuildingType.Special ||
			template.id !== BuildingService.SHADOW_GUARD_BUILDING_ID
		) {
			return {
				success: false,
				error: 'Заказ теневых стражей доступен только в штабе Теневой стражи',
			};
		}

		const goldCost = count * BuildingService.SHADOW_GUARD_GOLD_COST;
		const peopleCost = count * BuildingService.SHADOW_GUARD_PEOPLE_COST;
		const currentGold = ctx.resourceManager.getResource(ResourceType.Gold).count;
		const freePeople = ctx.populationManager.getFreePeople();

		if (currentGold < goldCost) {
			return { success: false, error: 'Недостаточно золота' };
		}

		if (freePeople < peopleCost) {
			return { success: false, error: 'Недостаточно свободного населения' };
		}

		const tookGold = ctx.resourceManager.updateResource(ResourceType.Gold, -goldCost);
		if (!tookGold) {
			return { success: false, error: 'Недостаточно золота' };
		}

		const tookPeople = ctx.populationManager.updatePeople(-peopleCost);
		if (!tookPeople) {
			ctx.resourceManager.updateResource(ResourceType.Gold, goldCost);
			return { success: false, error: 'Недостаточно свободного населения' };
		}

		const result = ctx.buildingManager.addShadowGuardsToBuilding(
			buildingId,
			count
		);

		if (!result.success) {
			ctx.resourceManager.updateResource(ResourceType.Gold, goldCost);
			ctx.populationManager.updatePeople(peopleCost);
			return result;
		}

		this.profiles._internal.persistContext(ctx);

		return {
			success: true,
			building: result.building,
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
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
		this.profiles._internal.persistContext(ctx);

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

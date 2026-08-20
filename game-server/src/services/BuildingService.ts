import { BuildingLocation, BuildingType } from '../types/buildings.types';
import { getResearchersConfig } from '../config/researchers/loader';
import {
	hasCitySettlementConstruction,
	hasSpecialResearchConstruction,
	hasSpecialShadowGuardConstruction,
	hasSpecialSpyGuildConstruction,
	hasCombatArcherCampConstruction,
	hasCombatFlyingCampConstruction,
	hasCombatHorsemanCampConstruction,
	hasCombatPorterCampConstruction,
	hasCombatWarriorBarracksConstruction,
	getCombatArcherUnitStats,
	getCombatFlyingUnitStats,
	getCombatHorsemanUnitStats,
	getCombatPorterUnitStats,
	getCombatWarriorUnitStats,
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
	private static readonly PORTER_CAMP_BUILDING_ID = 10;
	private static readonly WARRIOR_BARRACKS_BUILDING_ID = 11;
	private static readonly HORSEMAN_CAMP_BUILDING_ID = 12;
	private static readonly ARCHER_CAMP_BUILDING_ID = 13;
	private static readonly FLYING_CAMP_BUILDING_ID = 14;
	private static readonly DEFAULT_PORTER_ORDER_LIMIT = 50;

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
				buildingTemplate?.type === BuildingType.Combat &&
				buildingTemplate.id === BuildingService.PORTER_CAMP_BUILDING_ID &&
				!hasCombatPorterCampConstruction(
					ctx.scienceManager.getCompletedScienceLevels()
				)
			) {
				return {
					success: false,
					error: 'Строительство Лагеря носильщиков доступно после изучения науки "Лагерь носильщиков"',
				};
			}

			if (
				buildingTemplate?.type === BuildingType.Combat &&
				buildingTemplate.id === BuildingService.WARRIOR_BARRACKS_BUILDING_ID &&
				!hasCombatWarriorBarracksConstruction(
					ctx.scienceManager.getCompletedScienceLevels()
				)
			) {
				return {
					success: false,
					error: 'Строительство Казарм воинов доступно после изучения науки "Казармы воинов"',
				};
			}

			if (
				buildingTemplate?.type === BuildingType.Combat &&
				buildingTemplate.id === BuildingService.HORSEMAN_CAMP_BUILDING_ID &&
				!hasCombatHorsemanCampConstruction(
					ctx.scienceManager.getCompletedScienceLevels()
				)
			) {
				return {
					success: false,
					error: 'Строительство Лагеря всадников доступно после изучения науки "Лагерь всадников"',
				};
			}

			if (
				buildingTemplate?.type === BuildingType.Combat &&
				buildingTemplate.id === BuildingService.ARCHER_CAMP_BUILDING_ID &&
				!hasCombatArcherCampConstruction(
					ctx.scienceManager.getCompletedScienceLevels()
				)
			) {
				return {
					success: false,
					error: 'Строительство Лагеря лучников доступно после изучения науки "Лагерь лучников"',
				};
			}

			if (
				buildingTemplate?.type === BuildingType.Combat &&
				buildingTemplate.id === BuildingService.FLYING_CAMP_BUILDING_ID &&
				!hasCombatFlyingCampConstruction(
					ctx.scienceManager.getCompletedScienceLevels()
				)
			) {
				return {
					success: false,
					error: 'Строительство Лагеря летающих доступно после изучения науки "Лагерь летающих"',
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

	public orderPorters(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			const ctx = this.profiles.getContext(profileId);

			if (!Number.isInteger(count) || count <= 0) {
				return { success: false, error: 'Количество носильщиков должно быть > 0' };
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
				template.type !== BuildingType.Combat ||
				template.id !== BuildingService.PORTER_CAMP_BUILDING_ID
			) {
				return {
					success: false,
					error: 'Заказ носильщиков доступен только в Лагере носильщиков',
				};
			}

			const levelMaxOrderCount = template.levels.find(
				(level) => level.level === playerBuilding.level
			)?.maxUnitOrderCount;
			const maxOrderCount =
				typeof levelMaxOrderCount === 'number'
					? Math.max(1, Math.floor(levelMaxOrderCount))
					: BuildingService.DEFAULT_PORTER_ORDER_LIMIT;
			const currentTrainingPorters =
				playerBuilding.combatUnits?.trainingInProgress ?? 0;
			const availableOrderSlots = Math.max(
				0,
				maxOrderCount - currentTrainingPorters
			);

			if (count > availableOrderSlots) {
				return {
					success: false,
					error: `В этом здании можно заказать ещё ${availableOrderSlots} носильщиков`,
				};
			}

			const porterStats = getCombatPorterUnitStats(
				ctx.scienceManager.getCompletedScienceLevels()
			);
			const goldCost = count * porterStats.goldCost;
			const peopleCost = count * porterStats.peopleCost;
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

			const result = ctx.buildingManager.addPortersToBuilding(buildingId, count);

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

	public orderWarriors(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			const ctx = this.profiles.getContext(profileId);

			if (!Number.isInteger(count) || count <= 0) {
				return { success: false, error: 'Количество воинов должно быть > 0' };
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
				template.type !== BuildingType.Combat ||
				template.id !== BuildingService.WARRIOR_BARRACKS_BUILDING_ID
			) {
				return {
					success: false,
					error: 'Заказ воинов доступен только в Казармах воинов',
				};
			}

			const levelMaxOrderCount = template.levels.find(
				(level) => level.level === playerBuilding.level
			)?.maxUnitOrderCount;
			const maxOrderCount =
				typeof levelMaxOrderCount === 'number'
					? Math.max(1, Math.floor(levelMaxOrderCount))
					: BuildingService.DEFAULT_PORTER_ORDER_LIMIT;
			const currentTrainingWarriors =
				playerBuilding.combatUnits?.trainingInProgress ?? 0;
			const availableOrderSlots = Math.max(
				0,
				maxOrderCount - currentTrainingWarriors
			);

			if (count > availableOrderSlots) {
				return {
					success: false,
					error: `В этом здании можно заказать ещё ${availableOrderSlots} воинов`,
				};
			}

			const warriorStats = getCombatWarriorUnitStats(
				ctx.scienceManager.getCompletedScienceLevels()
			);
			const goldCost = count * warriorStats.goldCost;
			const peopleCost = count * warriorStats.peopleCost;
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

			const result = ctx.buildingManager.addWarriorsToBuilding(buildingId, count);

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

	public orderHorsemen(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			const ctx = this.profiles.getContext(profileId);

			if (!Number.isInteger(count) || count <= 0) {
				return { success: false, error: 'Количество всадников должно быть > 0' };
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
				template.type !== BuildingType.Combat ||
				template.id !== BuildingService.HORSEMAN_CAMP_BUILDING_ID
			) {
				return {
					success: false,
					error: 'Заказ всадников доступен только в Лагере всадников',
				};
			}

			const levelMaxOrderCount = template.levels.find(
				(level) => level.level === playerBuilding.level
			)?.maxUnitOrderCount;
			const maxOrderCount =
				typeof levelMaxOrderCount === 'number'
					? Math.max(1, Math.floor(levelMaxOrderCount))
					: BuildingService.DEFAULT_PORTER_ORDER_LIMIT;
			const currentTrainingHorsemen =
				playerBuilding.combatUnits?.trainingInProgress ?? 0;
			const availableOrderSlots = Math.max(
				0,
				maxOrderCount - currentTrainingHorsemen
			);

			if (count > availableOrderSlots) {
				return {
					success: false,
					error: `В этом здании можно заказать ещё ${availableOrderSlots} всадников`,
				};
			}

			const horsemanStats = getCombatHorsemanUnitStats(
				ctx.scienceManager.getCompletedScienceLevels()
			);
			const goldCost = count * horsemanStats.goldCost;
			const peopleCost = count * horsemanStats.peopleCost;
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

			const result = ctx.buildingManager.addHorsemenToBuilding(buildingId, count);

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

	public orderArchers(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			const ctx = this.profiles.getContext(profileId);

			if (!Number.isInteger(count) || count <= 0) {
				return { success: false, error: 'Количество лучников должно быть > 0' };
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
				template.type !== BuildingType.Combat ||
				template.id !== BuildingService.ARCHER_CAMP_BUILDING_ID
			) {
				return {
					success: false,
					error: 'Заказ лучников доступен только в Лагере лучников',
				};
			}

			const levelMaxOrderCount = template.levels.find(
				(level) => level.level === playerBuilding.level
			)?.maxUnitOrderCount;
			const maxOrderCount =
				typeof levelMaxOrderCount === 'number'
					? Math.max(1, Math.floor(levelMaxOrderCount))
					: BuildingService.DEFAULT_PORTER_ORDER_LIMIT;
			const currentTrainingArchers =
				playerBuilding.combatUnits?.trainingInProgress ?? 0;
			const availableOrderSlots = Math.max(
				0,
				maxOrderCount - currentTrainingArchers
			);

			if (count > availableOrderSlots) {
				return {
					success: false,
					error: `В этом здании можно заказать ещё ${availableOrderSlots} лучников`,
				};
			}

			const archerStats = getCombatArcherUnitStats(
				ctx.scienceManager.getCompletedScienceLevels()
			);
			const goldCost = count * archerStats.goldCost;
			const peopleCost = count * archerStats.peopleCost;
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

			const result = ctx.buildingManager.addArchersToBuilding(buildingId, count);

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

	public orderFlying(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			const ctx = this.profiles.getContext(profileId);

			if (!Number.isInteger(count) || count <= 0) {
				return { success: false, error: 'Количество летающих должно быть > 0' };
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
				template.type !== BuildingType.Combat ||
				template.id !== BuildingService.FLYING_CAMP_BUILDING_ID
			) {
				return {
					success: false,
					error: 'Заказ летающих доступен только в Лагере летающих',
				};
			}

			const levelMaxOrderCount = template.levels.find(
				(level) => level.level === playerBuilding.level
			)?.maxUnitOrderCount;
			const maxOrderCount =
				typeof levelMaxOrderCount === 'number'
					? Math.max(1, Math.floor(levelMaxOrderCount))
					: BuildingService.DEFAULT_PORTER_ORDER_LIMIT;
			const currentTrainingFlying =
				playerBuilding.combatUnits?.trainingInProgress ?? 0;
			const availableOrderSlots = Math.max(
				0,
				maxOrderCount - currentTrainingFlying
			);

			if (count > availableOrderSlots) {
				return {
					success: false,
					error: `В этом здании можно заказать ещё ${availableOrderSlots} летающих`,
				};
			}

			const flyingStats = getCombatFlyingUnitStats(
				ctx.scienceManager.getCompletedScienceLevels()
			);
			const goldCost = count * flyingStats.goldCost;
			const peopleCost = count * flyingStats.peopleCost;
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

			const result = ctx.buildingManager.addFlyingToBuilding(buildingId, count);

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

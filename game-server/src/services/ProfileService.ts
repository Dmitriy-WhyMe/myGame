import {
	BuildingManager,
	CompletedBuildingInfo,
} from '../core/BuildingManager';
import { PopulationManager } from '../core/PopulationManager';
import { ResourceManager } from '../core/ResourceManager';

import {
	BuildingLocation,
	PlayerBuilding,
	BuildingType,
} from '../types/buildings.types';
import { playerProfile } from '../types/playerProfile.types';

import { mainBuilding } from '../data/buildings';
import { getConstruction } from '../config/construction/loader';
import { normalizeProfileMissions } from '../domain/missions';
import { upsertProfile } from '../storage/profiles.store';

export interface PlayerGameContext {
	profile: playerProfile;
	buildingManager: BuildingManager;
	resourceManager: ResourceManager;
	populationManager: PopulationManager;
	mainBuildingCapacityApplied: number;
}

const MAIN_BUILDING_TEMPLATE_ID = 0;
const MAIN_BUILDING_PLAYER_ID = 'main_building';

export class ProfileService {
	private profiles: Map<number, PlayerGameContext> = new Map();

	private getConstructionConfig() {
		return getConstruction();
	}

	public createProfile(profile: playerProfile): void {
		if (this.profiles.has(profile.id)) return;
		const missionsChanged = normalizeProfileMissions(profile);
		if (missionsChanged) upsertProfile(profile);

		const resourceManager = new ResourceManager();
		const populationManager = new PopulationManager();

		const initialMainLevel =
			profile.possessions?.[0]?.mainBuildingLvl &&
			profile.possessions[0].mainBuildingLvl > 0
				? profile.possessions[0].mainBuildingLvl
				: 1;

		const mainBuildingPb: PlayerBuilding = {
			id: MAIN_BUILDING_PLAYER_ID,
			buildingId: MAIN_BUILDING_TEMPLATE_ID,
			level: initialMainLevel,
			targetLevel: undefined,
			isConstructing: false,
			isQueued: false,
			location: BuildingLocation.Main,
			cellPosition: 0,
			type: BuildingType.Main,
			lastCollected: Date.now(),
			isNew: false,
		};

		const buildingManager = new BuildingManager([mainBuildingPb], {
			getFreeBuilders: () => populationManager.getFreePeople(),
			reserveBuilders: (count) => populationManager.reserveBuilders(count),
			releaseBuilders: (count) => populationManager.releaseBuilders(count),

			canStartConstruction: (cost, assignedBuilders) => {
				resourceManager.getAllResources();
				const okResources = resourceManager.hasResourcesForConstruction(cost);

				const required = cost.population ?? 0;
				const okBuilders = required <= 0 ? true : assignedBuilders > 0;

				return okResources && okBuilders;
			},

			onConstructionStart: (cost, assignedBuilders) => {
				resourceManager.deductResourcesForConstruction(cost);
				if (assignedBuilders > 0)
					populationManager.reserveBuilders(assignedBuilders);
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

	public getContext(profileId: number): PlayerGameContext {
		const ctx = this.profiles.get(profileId);
		if (!ctx) throw new Error(`Profile ${profileId} not found`);
		return ctx;
	}

	public getResourceManager(profileId: number): ResourceManager {
		return this.getContext(profileId).resourceManager;
	}

	public getBuildingManager(profileId: number): BuildingManager {
		return this.getContext(profileId).buildingManager;
	}

	public flushReadyConstructions(profileId: number): void {
		const ctx = this.getContext(profileId);
		this.flushReadyConstructionsCtx(ctx);
	}

	public getGameState(profileId: number) {
		const ctx = this.getContext(profileId);

		const completed = ctx.buildingManager.completeAllReadyBuildings();
		this.applyStorageCapacityFromCompleted(ctx, completed);
		this.applyMainBuildingFromCompleted(ctx, completed);

		const currentMainLvl = ctx.profile.possessions?.[0]?.mainBuildingLvl ?? 1;
		this.applyMainBuildingBonusesAbsolute(ctx, currentMainLvl);

		this.syncProductionWithBuildings(ctx);
		ctx.resourceManager.getAllResources();
		ctx.buildingManager.processQueue();

		const { constructionSpeedMultiplier, baseMaxParallelConstructions } =
			this.getConstructionConfig();

		return {
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
			missions: ctx.profile.missions,
			mainBuildingLvl: currentMainLvl,
			availableBuildings: ctx.buildingManager.getAllBuildingTemplates(),
			construction: {
				speedMultiplier: constructionSpeedMultiplier,
				maxParallel: baseMaxParallelConstructions,
			},
			timestamp: Date.now(),
		};
	}

	// ===== internal helpers (раньше были private в GameService) =====

	private getMainLevelData(level: number) {
		return mainBuilding.levels.find((l) => l.level === level);
	}

	private applyMainBuildingBonusesAbsolute(
		ctx: PlayerGameContext,
		level: number
	): void {
		const levelData = this.getMainLevelData(level);
		if (!levelData) return;

		const nextCapacity = Math.max(0, levelData.capacity ?? 0);
		const delta = nextCapacity - ctx.mainBuildingCapacityApplied;

		if (delta !== 0) {
			ctx.resourceManager.addCapacityAll(delta);
			ctx.mainBuildingCapacityApplied = nextCapacity;
		}

		ctx.populationManager.setMainBuildingBonuses(
			levelData.accommodatesPeople ?? 0,
			levelData.populationGrowth ?? 0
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
			if (info.type !== BuildingType.Municipal) continue;

			const template = ctx.buildingManager.getBuildingTemplate(
				info.buildingTemplateId
			);
			if (!template || template.type !== BuildingType.Municipal) continue;

			const levelNew = template.levels.find((l) => l.level === info.newLevel);
			const capNew = levelNew?.capacity;
			if (typeof capNew !== 'number') continue;

			let delta = 0;
			if (info.isNew) {
				delta = capNew;
			} else if (info.newLevel > info.prevLevel) {
				const levelPrev = template.levels.find(
					(l) => l.level === info.prevLevel
				);
				const capPrev = levelPrev?.capacity ?? 0;
				delta = capNew - capPrev;
			}

			if (delta !== 0) ctx.resourceManager.addCapacityAll(delta);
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
			upsertProfile(ctx.profile);
		}

		this.applyMainBuildingBonusesAbsolute(ctx, mainCompleted.newLevel);
	}

	private flushReadyConstructionsCtx(ctx: PlayerGameContext): void {
		const completed = ctx.buildingManager.completeAllReadyBuildings();
		this.applyStorageCapacityFromCompleted(ctx, completed);
		this.applyMainBuildingFromCompleted(ctx, completed);
		this.syncProductionWithBuildings(ctx);
		ctx.buildingManager.processQueue();
	}

	// Нужны BuildingService / ResourceService:
	public _internal = {
		MAIN_BUILDING_TEMPLATE_ID,
		MAIN_BUILDING_PLAYER_ID,
		applyStorageCapacityFromCompleted: (
			ctx: PlayerGameContext,
			c: CompletedBuildingInfo[]
		) => this.applyStorageCapacityFromCompleted(ctx, c),
		applyMainBuildingFromCompleted: (
			ctx: PlayerGameContext,
			c: CompletedBuildingInfo[]
		) => this.applyMainBuildingFromCompleted(ctx, c),
		syncProductionWithBuildings: (ctx: PlayerGameContext) =>
			this.syncProductionWithBuildings(ctx),
		flushReadyConstructionsCtx: (ctx: PlayerGameContext) =>
			this.flushReadyConstructionsCtx(ctx),
		applyMainBuildingBonusesAbsolute: (ctx: PlayerGameContext, lvl: number) =>
			this.applyMainBuildingBonusesAbsolute(ctx, lvl),
	};
}

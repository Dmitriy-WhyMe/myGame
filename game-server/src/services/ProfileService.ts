import { warehouseLimits, withoutStorageAllocation } from '../core/storageAllocation';
import { ResourceType, type StorageAllocation } from '../types/resources.types';
import {
	BuildingManager,
	CompletedBuildingInfo,
} from '../core/BuildingManager';
import { PopulationManager } from '../core/PopulationManager';
import { ResourceManager } from '../core/ResourceManager';
import { ScienceManager } from '../core/ScienceManager';

import {
	BuildingLocation,
	PlayerBuilding,
	type BuildingTooltipStats,
	BuildingType,
} from '../types/buildings.types';
import { Possession, playerProfile } from '../types/playerProfile.types';

import { mainBuilding } from '../data/buildings';
import { getConstruction } from '../config/construction/loader';
import {
	getCityBuildingQueueAdditionalSlots,
	getCityConstructionSpeedMultiplier,
} from '../config/science';
import { normalizeProfileMissions } from '../domain/missions';
import { upsertProfile, upsertProfileStrict } from '../storage/profiles.store';
import { publishResearchReport } from './InboxService';
import { recordMonsterDiscovery } from './MonsterDiscovery';
import { killResearcherAtOrigin, markResearchAttemptCompleted } from './ResearchAutomation';
import { migrateResearchClock, projectResearchMission, RESEARCH_WAIT_MS } from './ResearchTiming';

export interface PlayerGameContext {
	profile: playerProfile;
	buildingManager: BuildingManager;
	resourceManager: ResourceManager;
	scienceManager: ScienceManager;
	populationManager: PopulationManager;
	mainBuildingCapacityApplied: number;
	buildingEconomicStats?: Record<string, BuildingTooltipStats>;
	// Managers belong to the city loaded when this context was created, not a mutable active flag.
	managedPossessionId?: number;
	managedPossessionCellKey?: string;
}

const MAIN_BUILDING_TEMPLATE_ID = 0;
const MAIN_BUILDING_PLAYER_ID = 'main_building';

export class ProfileService {
	private profiles: Map<number, PlayerGameContext> = new Map();
	private missionLastTickByProfileId: Map<number, number> = new Map();

	private getConstructionConfig() {
		return getConstruction();
	}

	private getActivePossession(profile: playerProfile): Possession | undefined {
		return (
			profile.possessions?.find((possession) => possession.active) ??
			profile.possessions?.[0]
		);
	}

	private getStoredBuildings(profile: playerProfile): PlayerBuilding[] {
		const possession = this.getActivePossession(profile);
		if (!possession || !Array.isArray(possession.buildings)) return [];

		return (possession.buildings as unknown[])
			.filter((building): building is PlayerBuilding => {
				if (!building || typeof building !== 'object') return false;
				const candidate = building as Partial<PlayerBuilding>;
				return (
					typeof candidate.id === 'string' &&
					typeof candidate.buildingId === 'number' &&
					typeof candidate.level === 'number' &&
					candidate.id !== MAIN_BUILDING_PLAYER_ID
				);
			})
			.map((building) => ({ ...building }));
	}

	private managedPossession(ctx: PlayerGameContext): Possession | undefined {
		return ctx.profile.possessions.find(p =>
			p.id === ctx.managedPossessionId && p.cellKey === ctx.managedPossessionCellKey);
	}

	private snapshotContext(ctx: PlayerGameContext): void {
		const possession = this.managedPossession(ctx);
		if (!possession) return;

		const buildings = ctx.buildingManager
			.getPlayerBuildings()
			.filter((building) => building.id !== MAIN_BUILDING_PLAYER_ID);

		possession.buildings = buildings as unknown as Possession['buildings'];
		possession.people = ctx.populationManager.getPeople();
		possession.resources = ctx.resourceManager.getAllResources();
		ctx.profile.science = ctx.scienceManager.getScience();
	}

	public persistResearchContext(ctx:PlayerGameContext):void {
		this.snapshotContext(ctx);
		upsertProfileStrict(ctx.profile);
	}

	private persistContext(ctx: PlayerGameContext): void {
		this.snapshotContext(ctx);
		upsertProfile(ctx.profile);
	}

	public createProfile(profile: playerProfile): void {
		if (this.profiles.has(profile.id)) return;
		const missionsChanged = normalizeProfileMissions(profile);
		if (missionsChanged) upsertProfile(profile);

		const activePossession = this.getActivePossession(profile);
		const resourceManager = new ResourceManager(activePossession?.resources, activePossession?.storageAllocation);
		const scienceManager = new ScienceManager(profile.science);
		const populationManager = new PopulationManager(activePossession?.people);

		const initialMainLevel =
			activePossession?.mainBuildingLvl && activePossession.mainBuildingLvl > 0
				? activePossession.mainBuildingLvl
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

		const buildingManager = new BuildingManager(
			[mainBuildingPb, ...this.getStoredBuildings(profile)],
			{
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

			getConstructionSpeedMultiplier: () =>
				getCityConstructionSpeedMultiplier(
					scienceManager.getCompletedScienceLevels()
				),

			getAdditionalParallelConstructions: () =>
				getCityBuildingQueueAdditionalSlots(
					scienceManager.getCompletedScienceLevels()
				),

			getCompletedScienceLevels: () =>
				scienceManager.getCompletedScienceLevels(),
			}
		);

		const ctx: PlayerGameContext = {
			profile,
			resourceManager,
			scienceManager,
			populationManager,
			buildingManager,
			mainBuildingCapacityApplied: 0,
			managedPossessionId: activePossession?.id,
			managedPossessionCellKey: activePossession?.cellKey,
		};

		this.applyMainBuildingBonusesAbsolute(ctx, initialMainLevel);
		this.profiles.set(profile.id, ctx);
		this.missionLastTickByProfileId.set(profile.id, Date.now());

		this.syncProductionWithBuildings(ctx);
	}

	public getProfile(profileId: number): playerProfile | undefined {
		return this.profiles.get(profileId)?.profile;
	}

	public removeProfile(profileId: number): void {
		const ctx = this.profiles.get(profileId);
		ctx?.resourceManager.stop();
		ctx?.populationManager.stop();
		ctx?.scienceManager.stop();
		this.profiles.delete(profileId);
		this.missionLastTickByProfileId.delete(profileId);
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

	public selectScience(
		profileId: number,
		scienceId: string
	): { success: boolean; error?: string } {
		const ctx = this.getContext(profileId);
		const result = ctx.scienceManager.selectScience(scienceId);
		if (result.success) {
			this.syncProductionWithBuildings(ctx);
			ctx.buildingManager.processQueue();
			this.persistContext(ctx);
		}
		return result;
	}

	public flushReadyConstructions(profileId: number): void {
		const ctx = this.getContext(profileId);
		this.flushReadyConstructionsCtx(ctx);
	}

	public setStorageAllocation(profileId: number, possessionId: number, allocation: StorageAllocation) {
		const ctx = this.getContext(profileId);
		const city = this.managedPossession(ctx);
		if (!city || city.id !== possessionId || this.getActivePossession(ctx.profile) !== city) return null;
		this.snapshotContext(ctx); // settle production under old limits
		const manager = ctx.resourceManager;
		const warehouseCapacity = manager.getCapacityAll();
		const caps = warehouseLimits(warehouseCapacity, allocation);
		const resources = { ...city.resources };
		for (const type of Object.values(ResourceType)) {
			resources[type] = { ...city.resources[type], maxCapacity: caps[type] };
		}
		const updated = { ...city, resources, storageAllocation: { ...allocation } };
		// Commit before exposing the new limits. On a disk failure neither the balances
		// nor any live/public share has been changed by the redistribution.
		upsertProfileStrict({ ...ctx.profile,
			possessions: ctx.profile.possessions.map(p => p === city ? updated : p) });
		manager.setStorageAllocation(allocation);
		city.resources = resources;
		city.storageAllocation = updated.storageAllocation;
		return { profileId, possessionId, resources, people: city.people, warehouseCapacity,
			storageAllocation: updated.storageAllocation, resourceProductionBreakdown: manager.getProductionBreakdown(), timestamp: Date.now() };
	}

	public getGameState(profileId: number) {
		const ctx = this.getContext(profileId);

		const completed = ctx.buildingManager.completeAllReadyBuildings();
		this.applyStorageCapacityFromCompleted(ctx, completed);
		this.applyMainBuildingFromCompleted(ctx, completed);

		const currentMainLvl = this.managedPossession(ctx)?.mainBuildingLvl ?? 1;
		this.applyMainBuildingBonusesAbsolute(ctx, currentMainLvl);

		this.syncProductionWithBuildings(ctx);
		ctx.resourceManager.getAllResources();
		ctx.buildingManager.processQueue();
		this.tickMissions(ctx);
		this.persistContext(ctx);

		const baseMaxParallelConstructions =
			this.getEffectiveMaxParallelConstructions(ctx);
		const constructionSpeedMultiplier =
			this.getEffectiveConstructionSpeedMultiplier(ctx);

		return {
			profileId: ctx.profile.id,
			possessionId: ctx.managedPossessionId,
			warehouseCapacity: ctx.resourceManager.getCapacityAll(),
			storageAllocation: ctx.resourceManager.getStorageAllocation(),
			resourceProductionBreakdown: ctx.resourceManager.getProductionBreakdown(),
			buildingTooltipStats: ctx.buildingManager.getBuildingTooltipStats(ctx.resourceManager.getProductionBreakdown(), ctx.buildingEconomicStats),
			resources: ctx.resourceManager.getAllResources(),
			science: ctx.scienceManager.getScience(),
			scienceTree: ctx.scienceManager.getScienceTree(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
			missions: ctx.profile.missions.map(m => projectResearchMission(m)),
			exploredCells: ctx.profile.exploredCells,
			mainBuildingLvl: currentMainLvl,
			availableBuildings: ctx.buildingManager.getAllBuildingTemplates(),
			construction: {
				speedMultiplier: constructionSpeedMultiplier,
				maxParallel: baseMaxParallelConstructions,
			},
			timestamp: Date.now(),
		};
	}

	public getSpySnapshot(profileId: number, possessionId?: number) {
		const ctx = this.getContext(profileId);
		const possession =
			ctx.profile.possessions?.find((item) => item.id === possessionId) ??
			ctx.profile.possessions?.find((item) => item.active) ??
			ctx.profile.possessions?.[0] ??
			null;
		const currentMainLvl = possession?.mainBuildingLvl ?? 1;

		return {
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
			buildings: ctx.buildingManager.getPlayerBuildings(),
			mainBuildingLvl: currentMainLvl,
			availableBuildings: ctx.buildingManager.getAllBuildingTemplates(),
			possession: possession ? withoutStorageAllocation(possession) : null,
			profileId: ctx.profile.id,
			timestamp: Date.now(),
			readOnly: true,
		};
	}

	// ===== internal helpers (раньше были private в GameService) =====

	private getMainLevelData(level: number) {
		return mainBuilding.levels.find((l) => l.level === level);
	}

	private getEffectiveConstructionSpeedMultiplier(
		ctx: PlayerGameContext
	): number {
		const { constructionSpeedMultiplier } = this.getConstructionConfig();
		const scienceMultiplier = getCityConstructionSpeedMultiplier(
			ctx.scienceManager.getCompletedScienceLevels()
		);

		return constructionSpeedMultiplier * scienceMultiplier;
	}

	private getEffectiveMaxParallelConstructions(ctx: PlayerGameContext): number {
		const { baseMaxParallelConstructions } = this.getConstructionConfig();
		const additionalSlots = getCityBuildingQueueAdditionalSlots(
			ctx.scienceManager.getCompletedScienceLevels()
		);

		return baseMaxParallelConstructions + additionalSlots;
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
		const productions = ctx.buildingManager.calculateProductionBreakdown();
		ctx.resourceManager.setProductionRates(productions);
		ctx.buildingEconomicStats = ctx.buildingManager.getBuildingEconomicStats();
		ctx.scienceManager.setProductionRate(
			ctx.buildingManager.calculateScienceProduction(ctx.buildingEconomicStats)
		);

		const currentMainLvl = this.managedPossession(ctx)?.mainBuildingLvl ?? 1;
		const mainCapacity =
			this.getMainLevelData(currentMainLvl)?.capacity ?? 0;
		const warehouseCapacity = ctx.buildingManager.calculateWarehouseCapacity(ctx.buildingEconomicStats);
		ctx.resourceManager.reloadCapacityFromConfig();
		ctx.resourceManager.addCapacityAll(mainCapacity + warehouseCapacity);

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

		const possession = this.managedPossession(ctx);
		if (possession) {
			possession.mainBuildingLvl = mainCompleted.newLevel;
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
		this.persistContext(ctx);
	}

	// Нужны BuildingService / ResourceService:
	/** Research arrivals/returns resolve only from a leased Rust queue job. */
	public processResearchEvents(ctx: PlayerGameContext, now=Date.now()): boolean {
		let changed=false;
		ctx.profile.missions=ctx.profile.missions.filter(mission=>{
			if (mission.target!=='CellResearch') return true;
			if (migrateResearchClock(mission,now)) changed=true;
			const arrivalAt=mission.arrivalAt!;
			const returnAt=mission.returnAt!;
			if (!mission.arrivalResolved) {
				if (now<arrivalAt || now<(mission.researchRetryAt??0)) return true;
				if (!mission.researchOutcome) {
					const deathChance=Number(mission.deathChance)||0;
					mission.researchOutcome=Math.random()*100<deathChance?'death':'success';
					mission.researchOutcomeAt=now;
				}
				if (mission.researchOutcome==='death') {
					killResearcherAtOrigin(ctx,mission);
					publishResearchReport(ctx.profile,mission,false,null,now);
					markResearchAttemptCompleted(ctx,mission);
					changed=true;
					return false;
				}
				let found;
				try {
					found=recordMonsterDiscovery(ctx.profile,mission.placeArrival.cellKeyPossession,mission.researchOutcomeAt??now);
				} catch {
					// Keep the already rolled outcome and retry later, never reroll.
					mission.researchRetryAt=now+RESEARCH_WAIT_MS;
					changed=true;
					return true;
				}
				delete mission.researchRetryAt;
				publishResearchReport(ctx.profile,mission,true,found?{level:found.level,newlyDiscovered:found.newlyDiscovered}:null,now);
				markResearchAttemptCompleted(ctx,mission);
				const cell=mission.placeArrival.cellKeyPossession;
				if (!Array.isArray(ctx.profile.exploredCells)) ctx.profile.exploredCells=[];
				if (!ctx.profile.exploredCells.includes(cell)) ctx.profile.exploredCells.push(cell);
				if (/^[1-9]\d*-[1-9]\d*-[1-9]\d*$/.test(cell)) ctx.profile.exploredAtByCell={...ctx.profile.exploredAtByCell,[cell]:now};
				mission.arrivalResolved=true;
				mission.timeRemaining=String(Math.max(0,Math.ceil((returnAt-now)/1000)));
				changed=true;
			}
			if (mission.arrivalResolved && now>=returnAt) {changed=true;return false;}
			return true;
		});
		return changed;
	}

	/** Refresh actual training/upgrade opportunities at a due event, without a broad state poll. */
	public prepareResearchBuildings(ctx:PlayerGameContext):boolean {
		const managed=ctx.profile.possessions.find(p=>p.id===ctx.managedPossessionId && p.cellKey===ctx.managedPossessionCellKey);
		const signature=(buildings:PlayerBuilding[])=>JSON.stringify(buildings.filter(b=>b.buildingId===7)
			.map(b=>[b.id,b.level,b.isConstructing,b.isQueued,b.researchers?.aliveResearchers,b.researchers?.trainingInProgress,b.researchers?.nextReadyAt]));
		const before=signature((managed?.buildings??[]) as unknown as PlayerBuilding[]);
		const completed=ctx.buildingManager.completeAllReadyBuildings();
		if (completed.length) {
			this.applyStorageCapacityFromCompleted(ctx,completed);
			this.applyMainBuildingFromCompleted(ctx,completed);
			this.syncProductionWithBuildings(ctx);
			ctx.buildingManager.processQueue();
		}
		const after=signature(ctx.buildingManager.getPlayerBuildings());
		return completed.length>0 || before!==after;
	}

	/** Existing non-research tick path remains for the rest of the game. */
	private tickMissions(ctx:PlayerGameContext):void {
		if (!Array.isArray(ctx.profile.missions)||ctx.profile.missions.length===0) {
			this.missionLastTickByProfileId.set(ctx.profile.id,Date.now());
			return;
		}
		const now=Date.now(), lastTick=this.missionLastTickByProfileId.get(ctx.profile.id)??now;
		const elapsedSec=Math.floor((now-lastTick)/1000);
		if (elapsedSec<=0&&!ctx.profile.missions.some(m=>m.target==='Battle')) return;
		let changed=false;
		ctx.profile.missions=ctx.profile.missions.filter(mission=>{
			if (mission.target==='CellResearch') return true;
			const remaining=Number(mission.timeRemaining);
			const next=mission.target==='Battle'&&Number.isFinite(mission.returnAt)?
				Math.max(0,Math.ceil((mission.returnAt!-now)/1000)):
				Math.max(0,(Number.isFinite(remaining)?remaining:0)-elapsedSec);
			if (mission.timeRemaining!==String(next)) changed=true;
			mission.timeRemaining=String(next);
			if (next<=0&&mission.target!=='Battle') {changed=true;return false;}
			return true;
		});
		this.missionLastTickByProfileId.set(ctx.profile.id,lastTick+Math.max(0,elapsedSec)*1000);
		if (changed) upsertProfile(ctx.profile);
	}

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
		snapshotContext: (ctx: PlayerGameContext) => this.snapshotContext(ctx),
		persistContext: (ctx: PlayerGameContext) => this.persistContext(ctx),
	};
}

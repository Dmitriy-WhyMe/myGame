import { withoutStorageAllocation } from '../core/storageAllocation';
// src/services/GameService.ts
import { currentMonsterCells, isMonsterDiscovered } from './MonsterDiscovery';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import type { ResearchAutoConfig, ResearchOrigin, ResearchSpeed } from '../types/research.types';
import { changeResearchAuto, freeResearchersByBuilding, isResearchSpeed, researchAutoState, scheduleResearch } from './ResearchAutomation';
import { ResearchSchedulerBridge } from './ResearchSchedulerBridge';
import { hasActiveResearchAuto, needsResearchJob, nextResearchDueAt, RESEARCH_WAIT_MS } from './ResearchTiming';
import { ProfileService } from './ProfileService';
import { BuildingService } from './BuildingService';
import { ResourceService } from './ResourceService';
import type { playerProfile } from '../types/playerProfile.types';
import { BuildingLocation, BuildingType } from '../types/buildings.types';
import { ResourceType, type StorageAllocation, type PlayerResources } from '../types/resources.types';
import { BuildingManager } from '../core/BuildingManager';
import { ResourceManager } from '../core/ResourceManager';
import { getMaxPlayerMissions, getMissionSpeedMultiplier, getTargetMissionMultiplier } from '../domain/missions';
import { enqueueReport, flushReports, makeBattleReport, deferResearchDelivery, commitResearchDelivery } from './InboxService';
import { BattleServiceClient, type BattleUnit } from './BattleServiceClient';
import { getCombatUnitPublicStats } from '../core/buildings/combatUnits';
import type { PlayerBuilding } from '../types/buildings.types';
import { loadProfilesSafe, loadProfilesStrict, upsertProfile, upsertProfiles } from '../storage/profiles.store';
import type { playerMission } from '../types/missions.types';
import {
	MonsterServiceClient,
	type MonsterDetails,
	type MonsterTroops,
} from './MonsterServiceClient';
import {
	getSpecialFieldResearchDeathChanceReduction,
	getSpecialSpyGuildSpyRange,
} from '../config/science';

const MAP_FILE = path.resolve(__dirname, '..', 'data', 'map_70x20.json');
const SUB_COLS = 9;
const SUB_ROWS = 7;
const SECONDS_PER_CELL_AT_FULL_SPEED = 60;
const SHADOW_GUARD_SPY_POWER = 3;
const SHADOW_GUARD_COUNTER_SPY_POWER = 2;
const SPY_SUCCESS_GUARD_DESTROY_RATIO = 0.9;

const RESEARCH_SPEEDS: Record<
	string,
	{ speedMultiplier: number; deathChance: number }
> = {
	slow: { speedMultiplier: 0.25, deathChance: 2.5 },
	normal: { speedMultiplier: 0.5, deathChance: 5 },
	fast: { speedMultiplier: 0.75, deathChance: 7.5 },
	veryFast: { speedMultiplier: 1, deathChance: 10 },
};

type MapSubCell = {
	key?: string;
	innerIndex: number;
	terrain: string;
	cellsCount?: number;
};

type MapBigCell = {
	key: string;
	x?: number;
	y?: number;
	subCells: MapSubCell[];
};

type MapData = {
	meta?: { bigWidth?: number; bigHeight?: number };
	map: MapBigCell[];
};

export class GameService {
	private readonly profiles = new ProfileService();
	private readonly buildings = new BuildingService(this.profiles);
	private readonly resources = new ResourceService(this.profiles);
	private readonly battles = new BattleServiceClient();
	private readonly monsters = new MonsterServiceClient();
	private readonly resolvingBattles = new Set<string>();
	private readonly researchDirty=new Set<number>();
	private readonly researchOpportunity=new Map<number,string>();
	private researchOccupiedCache?:{expires:number;cells:Set<string>};
	private mapCache?:{version:string;map:MapData};
	private readonly researchScheduler=new ResearchSchedulerBridge({
		reconcile:()=>loadProfilesStrict().profiles
			.filter(profile=>needsResearchJob(profile)||this.researchDirty.has(profile.id))
			.map(profile=>({profileId:profile.id,dueAt:this.researchDirty.has(profile.id)?Date.now():nextResearchDueAt(profile,true)!})),
		dueAt:(profileId,urgent)=>this.researchDueAt(profileId,urgent),
		process:profileId=>this.processResearchJob(profileId),
	});
	public startResearchScheduler():void { this.researchScheduler.start(); }
	public stopResearchScheduler():void { this.researchScheduler.stop(); }

	private researchDueAt(profileId:number,urgent=false):number|null {
		const profile=this.getProfile(profileId)??loadProfilesStrict().profiles.find(p=>p.id===profileId);
		return profile?(this.researchDirty.has(profileId)?Date.now():nextResearchDueAt(profile,urgent)):null;
	}
	private wakeResearch(profileId:number,urgent=true):void {
		const profile=this.getProfile(profileId);
		if (profile && needsResearchJob(profile)) this.researchScheduler.notify(profileId,urgent);
	}

	// ====== profiles ======
	public createProfile(profile: playerProfile): void {
		this.researchOccupiedCache=undefined;
		this.profiles.createProfile(profile);
	}

	public getProfile(profileId: number): playerProfile | undefined {
		return this.profiles.getProfile(profileId);
	}

	public removeProfile(profileId: number): void {
		this.researchOccupiedCache=undefined;
		this.researchDirty.delete(profileId);
		this.researchOpportunity.delete(profileId);
		this.profiles.removeProfile(profileId);
		this.researchScheduler.notify(profileId,false);
	}

	// ====== buildings ======
	public constructBuilding(
		profileId: number,
		buildingId: number,
		location: BuildingLocation,
		cellPosition?: number
	): any {
		return this.buildings.constructBuilding(
			profileId,
			buildingId,
			location,
			cellPosition
		);
	}

	public upgradeBuilding(profileId: number, buildingId: string): any {
		const result=this.buildings.upgradeBuilding(profileId, buildingId);
		if (result.success) this.wakeResearch(profileId);
		return result;
	}

	public deleteBuilding(profileId: number, buildingId: string): any {
		const result=this.buildings.deleteBuilding(profileId, buildingId);
		if (result.success) this.wakeResearch(profileId);
		return result;
	}

	public completeBuilding(profileId: number, buildingId: string): any {
		const result=this.buildings.completeBuilding(profileId, buildingId);
		if (result.success) this.wakeResearch(profileId);
		return result;
	}

	public getBuildingManager(profileId: number): BuildingManager {
		return this.profiles.getBuildingManager(profileId);
	}

	public orderResearchers(
		profileId: number,
		buildingId: string,
		count: number
	): any {
		const result=this.buildings.orderResearchers(profileId, buildingId, count);
		if (result.success) this.wakeResearch(profileId);
		return result;
	}

	public orderSpies(
		profileId: number,
		buildingId: string,
		count: number
	): any {
		return this.buildings.orderSpies(profileId, buildingId, count);
	}

	public orderShadowGuards(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			return this.buildings.orderShadowGuards(profileId, buildingId, count);
		}

	public orderPorters(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			return this.buildings.orderPorters(profileId, buildingId, count);
		}

	public orderWarriors(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			return this.buildings.orderWarriors(profileId, buildingId, count);
		}

	public orderHorsemen(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			return this.buildings.orderHorsemen(profileId, buildingId, count);
		}

	public orderArchers(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			return this.buildings.orderArchers(profileId, buildingId, count);
		}

	public orderFlying(
			profileId: number,
			buildingId: string,
			count: number
		): any {
			return this.buildings.orderFlying(profileId, buildingId, count);
		}

	public spyPossession(
		profileId: number,
		targetProfileId: number,
		targetPossessionId: number,
		spiesCount?: number
	): any {
		if (!Number.isInteger(targetProfileId) || targetProfileId <= 0) {
			return { success: false, error: 'targetProfileId is required' };
		}

		if (!Number.isInteger(targetPossessionId) || targetPossessionId <= 0) {
			return { success: false, error: 'targetPossessionId is required' };
		}

		if (profileId === targetProfileId) {
			return { success: false, error: 'Нельзя шпионить за своим владением' };
		}

		const attacker = this.profiles.getProfile(profileId);
		if (!attacker) return { success: false, error: 'Profile not found' };

		let defender = this.profiles.getProfile(targetProfileId);
		if (!defender) {
			const storedDefender = loadProfilesSafe().profiles.find(
				(profile) => profile.id === targetProfileId
			);
			if (!storedDefender) {
				return { success: false, error: 'Цель не найдена' };
			}

			this.profiles.createProfile(storedDefender);
			defender = this.profiles.getProfile(targetProfileId);
		}

		const targetPossession = defender?.possessions?.find(
			(possession) => possession.id === targetPossessionId
		);
		if (!targetPossession) {
			return { success: false, error: 'Владение не найдено' };
		}

		const spyRange = getSpecialSpyGuildSpyRange(
			this.profiles
				.getContext(profileId)
				.scienceManager.getCompletedScienceLevels()
		);
		const nearestDistance = this.getNearestBigCellDistanceToPossession(
			attacker,
			targetPossession.cellKey
		);

		if (nearestDistance === null) {
			return {
				success: false,
				error: 'Владение для отправки шпионов не найдено',
			};
		}

		if (nearestDistance > spyRange) {
			return {
				success: false,
				error: `Цель слишком далеко для шпионажа. Дальность: ${spyRange}`,
			};
		}

		const availableSpies = this.profiles
			.getBuildingManager(profileId)
			.getPlayerBuildings()
			.reduce((total, building) => total + (building.spies?.aliveSpies ?? 0), 0);

		const selectedSpies =
			typeof spiesCount === 'number' ? Math.floor(spiesCount) : availableSpies;
		if (!Number.isInteger(selectedSpies) || selectedSpies <= 0) {
			return { success: false, error: 'Не выбраны шпионы' };
		}

		if (selectedSpies > availableSpies) {
			return {
				success: false,
				error: `Недостаточно шпионов. Доступно: ${availableSpies}`,
			};
		}

		const defenderShadowGuards = this.profiles
			.getBuildingManager(targetProfileId)
			.getPlayerBuildings()
			.reduce(
				(total, building) =>
					total + (building.shadowGuards?.aliveShadowGuards ?? 0),
				0
			);

		const requiredSpies =
			defenderShadowGuards <= 0
				? 0
				: Math.ceil(
						defenderShadowGuards *
							SHADOW_GUARD_SPY_POWER *
							SPY_SUCCESS_GUARD_DESTROY_RATIO
					);
		const shadowGuardsKilledPotential = Math.floor(
			selectedSpies / SHADOW_GUARD_SPY_POWER
		);
		const shadowGuardsLost = Math.min(
			defenderShadowGuards,
			shadowGuardsKilledPotential
		);
		const spiesLost = Math.min(
			selectedSpies,
			defenderShadowGuards * SHADOW_GUARD_COUNTER_SPY_POWER
		);
		const spySuccess = defenderShadowGuards === 0 || selectedSpies >= requiredSpies;

		this.profiles.getBuildingManager(profileId).killAliveSpies(spiesLost);
		this.profiles
			.getBuildingManager(targetProfileId)
			.killAliveShadowGuards(shadowGuardsLost);

		return {
			success: true,
			spySuccess,
			availableSpies,
			selectedSpies,
			defenderShadowGuards,
			requiredSpies,
			report: {
				targetTitle: targetPossession.title,
				targetCellKey: targetPossession.cellKey,
				spiesBefore: selectedSpies,
				spiesLost,
				spiesAfter: Math.max(0, selectedSpies - spiesLost),
				shadowGuardsBefore: defenderShadowGuards,
				shadowGuardsLost,
				shadowGuardsAfter: Math.max(0, defenderShadowGuards - shadowGuardsLost),
			},
			buildings: this.profiles.getBuildingManager(profileId).getPlayerBuildings(),
			targetSnapshot: spySuccess
				? this.profiles.getSpySnapshot(targetProfileId, targetPossessionId)
				: undefined,
			targetPossession: withoutStorageAllocation(targetPossession),
		};
	}

	private async resolvePossessionBattle(
		profileId: number,
		targetProfileId: number,
		targetPossessionId: number,
		selectedUnits: Record<string, number>,
		fromMission = false
	): Promise<any> {
		if (!Number.isSafeInteger(targetProfileId) || targetProfileId <= 0 ||
			!Number.isSafeInteger(targetPossessionId) || targetPossessionId <= 0 ||
			profileId === targetProfileId) {
			return { success: false, error: 'Некорректная цель атаки' };
		}
		if (!selectedUnits || typeof selectedUnits !== 'object' || Array.isArray(selectedUnits)) {
			return { success: false, error: 'Выберите отряды для атаки' };
		}
		const requested = Object.entries(selectedUnits);
		if (requested.length === 0 || requested.some(([type, count]) =>
			!['porter', 'warrior', 'horseman', 'archer', 'flying'].includes(type) ||
			!Number.isSafeInteger(count) || count < 0
		)) return { success: false, error: 'Некорректный состав армии' };

		const attacker = this.profiles.getProfile(profileId);
		if (!attacker) return { success: false, error: 'Профиль не найден' };
		let defender = this.profiles.getProfile(targetProfileId);
		if (!defender) {
			const stored = loadProfilesSafe().profiles.find((profile) => profile.id === targetProfileId);
			if (!stored) return { success: false, error: 'Цель не найдена' };
			this.profiles.createProfile(stored);
			defender = this.profiles.getProfile(targetProfileId);
		}
		const target = defender?.possessions?.find((possession) => possession.id === targetPossessionId);
		if (!target) {
			return { success: false, error: 'Владение не найдено' };
		}

		const attackerContext = this.profiles.getContext(profileId);
		const defenderContext = this.profiles.getContext(targetProfileId);
		const attackerBuildings = attackerContext.buildingManager.getPlayerBuildings();
		const attackerScience = attackerContext.scienceManager.getCompletedScienceLevels();
		const defenderIsActive = target.id === defenderContext.managedPossessionId && target.cellKey === defenderContext.managedPossessionCellKey;
		const storedDefenderBuildings = Array.isArray(target.buildings)
			? target.buildings as unknown as PlayerBuilding[] : [];
		const defenderBuildings = defenderIsActive
			? defenderContext.buildingManager.getPlayerBuildings()
			: storedDefenderBuildings.map((building) => ({
				...building,
				combatUnits: building.combatUnits ? { ...building.combatUnits } : undefined,
			}));
		const attackerArmy = fromMission
			? this.getBattleArmyFromCounts(selectedUnits, attackerScience)
			: this.getBattleArmy(attackerBuildings, attackerScience, selectedUnits);
		if (!attackerArmy.length) return { success: false, error: 'Выберите хотя бы одного бойца' };
		for (const [type, count] of fromMission ? [] : requested) {
			if (count > attackerBuildings.reduce((sum, building) =>
				sum + (building.combatUnits?.unitType === type ? building.combatUnits.alive : 0), 0
			)) return { success: false, error: `Недостаточно бойцов: ${type}` };
		}
		const defenderArmy = this.getBattleArmy(defenderBuildings, defenderContext.scienceManager.getCompletedScienceLevels());
		let result;
		try {
			result = await this.battles.simulate(attackerArmy, defenderArmy);
		} catch (error) {
			console.error('Ошибка battle-service:', error);
			return { success: false, error: 'Сервис боя временно недоступен' };
		}
		if ((!fromMission && !this.sameCombatCounts(attackerBuildings, attackerContext.buildingManager.getPlayerBuildings())) ||
			!this.sameCombatCounts(defenderBuildings, defenderIsActive
				? defenderContext.buildingManager.getPlayerBuildings() : storedDefenderBuildings)) {
			return { success: false, error: 'Состав армий изменился. Повторите атаку' };
		}
		if (!fromMission) this.applyBattleLosses(attackerBuildings, attackerArmy, result.lossesA, attackerContext.buildingManager);
		this.applyBattleLosses(defenderIsActive ? defenderBuildings : storedDefenderBuildings, defenderArmy, result.lossesB,
			defenderIsActive ? defenderContext.buildingManager : undefined);
		const carryingCapacity = result.winner === 'a'
			? this.getArmyCarryingCapacity(result.a, attackerScience)
			: 0;
		const loot = result.winner === 'a'
			? this.transferLoot(
				carryingCapacity,
				defenderIsActive
					? defenderContext.resourceManager.getAllResources()
					: target.resources,
				fromMission ? undefined : attackerContext.resourceManager,
				defenderIsActive ? defenderContext.resourceManager : undefined
			)
			: this.emptyLoot();
		if (!fromMission) {
			this.profiles._internal.persistContext(attackerContext);
			this.profiles._internal.persistContext(defenderContext);
		}
		return {
			success: true,
			targetTitle: target.title,
			winner: result.winner,
			rounds: result.rounds,
			attacker: { before: attackerArmy, after: result.a, losses: result.lossesA },
			defender: { before: defenderArmy, after: result.b, losses: result.lossesB },
			loot,
			carryingCapacity,
			resources: attackerContext.resourceManager.getAllResources(),
			buildings: attackerContext.buildingManager.getPlayerBuildings(),
		};
	}

	private async resolveMonsterBattle(
		profileId: number,
		monsterId: number,
		selectedUnits: Record<string, number>,
		fromMission = false
	): Promise<any> {
		if (!Number.isSafeInteger(monsterId) || monsterId <= 0) {
			return { success: false, error: 'Некорректная цель атаки' };
		}
		if (!selectedUnits || typeof selectedUnits !== 'object' || Array.isArray(selectedUnits)) {
			return { success: false, error: 'Выберите отряды для атаки' };
		}
		const requested = Object.entries(selectedUnits);
		if (requested.length === 0 || requested.some(([type, count]) =>
			!['porter', 'warrior', 'horseman', 'archer', 'flying'].includes(type) ||
			!Number.isSafeInteger(count) || count < 0
		)) return { success: false, error: 'Некорректный состав армии' };

		const monsterResult = await this.monsters.getMonster(monsterId);
		if (!monsterResult.ok) {
			return {
				success: false,
				error: monsterResult.error.status === 404
					? 'Владение монстров не найдено'
					: 'Сервис монстров временно недоступен',
			};
		}

		const attacker = this.profiles.getProfile(profileId);
		if (!attacker) return { success: false, error: 'Профиль не найден' };
		const attackerContext = this.profiles.getContext(profileId);
		const attackerBuildings = attackerContext.buildingManager.getPlayerBuildings();
		const attackerScience = attackerContext.scienceManager.getCompletedScienceLevels();
		const attackerArmy = fromMission
			? this.getBattleArmyFromCounts(selectedUnits, attackerScience)
			: this.getBattleArmy(attackerBuildings, attackerScience, selectedUnits);
		if (!attackerArmy.length) return { success: false, error: 'Выберите хотя бы одного бойца' };
		for (const [type, count] of fromMission ? [] : requested) {
			if (count > attackerBuildings.reduce((sum, building) =>
				sum + (building.combatUnits?.unitType === type ? building.combatUnits.alive : 0), 0
			)) return { success: false, error: `Недостаточно бойцов: ${type}` };
		}

		const monster = monsterResult.data;
		const defenderArmy = this.getMonsterBattleArmy(monster.troops);
		let result;
		try {
			result = await this.battles.simulate(attackerArmy, defenderArmy);
		} catch (error) {
			console.error('Ошибка battle-service:', error);
			return { success: false, error: 'Сервис боя временно недоступен' };
		}
		if (!fromMission && !this.sameCombatCounts(attackerBuildings, attackerContext.buildingManager.getPlayerBuildings())) {
			return { success: false, error: 'Состав армии изменился. Повторите атаку' };
		}

		const remainingTroops = this.getMonsterTroops(result.b);
		const updateResult = await this.monsters.applyBattleResult(
			monster.id,
			monster.troops,
			remainingTroops
		);
		if (!updateResult.ok) {
			console.error('Не удалось сохранить результат боя у монстра:', updateResult.error);
			return {
				success: false,
				error: updateResult.error.status === 409
					? 'Армия монстров уже изменилась. Повторите атаку'
					: updateResult.error.status === 404
						? 'Владение монстров уже уничтожено'
						: updateResult.error.code === 'TIMEOUT'
							? 'Сервис монстров не ответил вовремя'
							: updateResult.error.status === 400
								? 'Сервис монстров отклонил результат боя'
								: 'Не удалось сохранить результат боя',
			};
		}

		if (!fromMission) this.applyBattleLosses(attackerBuildings, attackerArmy, result.lossesA, attackerContext.buildingManager);
		const carryingCapacity = updateResult.data.defeated && result.winner === 'a'
			? this.getArmyCarryingCapacity(result.a, attackerScience)
			: 0;
		const monsterResourceAmount = Math.max(1, Math.min(5, Math.floor(monster.level))) * 1000;
		const monsterResources = this.createLootResources(monsterResourceAmount);
		const loot = updateResult.data.defeated && result.winner === 'a'
			? this.transferLoot(
				carryingCapacity,
				monsterResources,
				fromMission ? undefined : attackerContext.resourceManager
			)
			: this.emptyLoot();
		if (!fromMission) this.profiles._internal.persistContext(attackerContext);
		return {
			success: true,
			targetTitle: `Логово [${monster.level}]`,
			winner: result.winner,
			rounds: result.rounds,
			attacker: { before: attackerArmy, after: result.a, losses: result.lossesA },
			defender: { before: defenderArmy, after: result.b, losses: result.lossesB },
			monsterDefeated: updateResult.data.defeated,
			loot,
			carryingCapacity,
			resources: attackerContext.resourceManager.getAllResources(),
			buildings: attackerContext.buildingManager.getPlayerBuildings(),
		};
	}

	private sameCombatCounts(before: PlayerBuilding[], after: PlayerBuilding[]): boolean {
		if (before.length !== after.length) return false;
		return before.every((building) => {
			const next = after.find((item) => item.id === building.id);
			return (building.combatUnits?.alive ?? 0) === (next?.combatUnits?.alive ?? 0);
		});
	}

	private getBattleArmy(
		buildings: PlayerBuilding[],
		science: Record<string, number>,
		selected?: Record<string, number>
	): BattleUnit[] {
		const counts = new Map<string, number>();
		for (const building of buildings) {
			const units = building.combatUnits;
			if (!units || units.alive <= 0) continue;
			counts.set(units.unitType, (counts.get(units.unitType) ?? 0) + units.alive);
		}
		return [...counts].flatMap(([type, available]) => {
			const count = selected ? (selected[type] ?? 0) : available;
			if (count <= 0) return [];
			const stats = getCombatUnitPublicStats({ unitType: type, total: 0, alive: 0, trainingInProgress: 0 }, science);
			if (!stats) return [];
			return [{ type, count, hp: stats.health, defense: stats.defense, attack: stats.attack }];
		});
	}

	private getBattleArmyFromCounts(counts: Record<string, number>, science: Record<string, number>): BattleUnit[] {
		return Object.entries(counts).flatMap(([type, count]) => {
			if (count <= 0) return [];
			const stats = getCombatUnitPublicStats(
				{ unitType: type, total: count, alive: count, trainingInProgress: 0 }, science
			);
			return stats ? [{ type, count, hp: stats.health, defense: stats.defense, attack: stats.attack }] : [];
		});
	}

	public async startBattleMission(
		profileId: number,
		target: { profileId?: number; possessionId?: number; monsterId?: number },
		units: Record<string, number>,
		speedMode = 'fast'
	): Promise<any> {
		const profile = this.profiles.getProfile(profileId);
		if (!profile) return { success: false, error: 'Профиль не найден' };
		if (!units || typeof units !== 'object' || Array.isArray(units) ||
			!Object.entries(units).length || Object.entries(units).some(([type, count]) =>
				!['porter', 'warrior', 'horseman', 'archer', 'flying'].includes(type) ||
				!Number.isSafeInteger(count) || count < 0
			)) return { success: false, error: 'Некорректный состав армии' };
		const context = this.profiles.getContext(profileId);
		const buildings = context.buildingManager.getPlayerBuildings();
		if (!this.getBattleArmy(buildings, context.scienceManager.getCompletedScienceLevels(), units).length) {
			return { success: false, error: 'Выберите хотя бы одного бойца' };
		}
		if (profile.missions.length >= getMaxPlayerMissions(context.scienceManager.getCompletedScienceLevels())) {
			return { success: false, error: 'Достигнут лимит миссий' };
		}
		for (const [type, count] of Object.entries(units)) {
			const available = buildings.reduce((sum, building) =>
				sum + (building.combatUnits?.unitType === type ? building.combatUnits.alive : 0), 0);
			if (count > available) return { success: false, error: `Недостаточно бойцов: ${type}` };
		}
		let targetCell = '';
		let title = '';
		let targetProfileId = '';
		if (target.monsterId !== undefined) {
			if (typeof target.monsterId !== 'number' || !Number.isSafeInteger(target.monsterId) || target.monsterId <= 0) {
				return { success: false, error: 'Некорректная цель атаки' };
			}
			const monster = await this.monsters.getMonster(target.monsterId);
			if (!monster.ok || !isMonsterDiscovered(profile, monster.data)) return { success: false, error: 'Владение монстров не найдено' };
			targetCell = monster.data.cell_key;
			title = `Логово [${monster.data.level}]`;
		} else {
			if (typeof target.profileId !== 'number' || typeof target.possessionId !== 'number' ||
				!Number.isSafeInteger(target.profileId) || !Number.isSafeInteger(target.possessionId) ||
				target.profileId === profileId) return { success: false, error: 'Некорректная цель атаки' };
			const defender = loadProfilesSafe().profiles.find((item) => item.id === target.profileId);
			const possession = defender?.possessions.find((item) => item.id === target.possessionId);
			if (!possession) return { success: false, error: 'Владение не найдено' };
			targetCell = possession.cellKey;
			title = possession.title;
			targetProfileId = String(target.profileId);
		}
		const active = profile.possessions.find((item) => item.active) ?? profile.possessions[0];
		if (!active || !targetCell) return { success: false, error: 'Не удалось определить путь миссии' };
		if (active.id !== context.managedPossessionId || active.cellKey !== context.managedPossessionCellKey)
			return { success: false, error: 'Перезайдите во владение перед отправкой миссии' };
		if (profile.missions.length >= getMaxPlayerMissions(context.scienceManager.getCompletedScienceLevels())) {
			return { success: false, error: 'Достигнут лимит миссий' };
		}
		const currentBuildings = context.buildingManager.getPlayerBuildings();
		for (const [type, count] of Object.entries(units)) {
			const available = currentBuildings.reduce((sum, building) =>
				sum + (building.combatUnits?.unitType === type ? building.combatUnits.alive : 0), 0);
			if (count > available) return { success: false, error: `Недостаточно бойцов: ${type}` };
		}
		const selectedSpeedMode = ['slow', 'normal', 'fast', 'veryFast'].includes(speedMode)
			? speedMode : 'fast';
		const baseTime = Math.max(60, this.getCellDistance(active.cellKey, targetCell) * SECONDS_PER_CELL_AT_FULL_SPEED);
		const multiplier = getTargetMissionMultiplier('Battle');
		const travelTime = Math.round((baseTime / getMissionSpeedMultiplier(selectedSpeedMode)) * multiplier);
		const startedAt = Date.now();
		const origins: Record<string, number> = {};
		for (const [type, count] of Object.entries(units)) {
			let remaining = count;
			for (const building of currentBuildings) {
				if (!remaining) break;
				if (building.combatUnits?.unitType !== type) continue;
				const taken = Math.min(remaining, building.combatUnits.alive);
				const stored = context.buildingManager.getPlayerBuilding(building.id)?.combatUnits;
				if (!stored) continue;
				stored.alive -= taken;
				origins[building.id] = taken;
				remaining -= taken;
			}
		}
		const mission: playerMission = {
			target: 'Battle', timeMultiplier: multiplier,
			baseGetThereTimeSec: baseTime, baseReturnTimeSec: baseTime,
			speedMode: selectedSpeedMode, startedAt, arrivalAt: startedAt + travelTime * 1000,
			returnAt: startedAt + travelTime * 2000,
			timeRemaining: String(travelTime * 2), getThereTime: String(travelTime),
			returnTime: String(travelTime), arrivalResolved: false,
			battleTarget: target, battleUnits: { ...units }, battleOrigins: origins,
			battleOriginPossessionId: active.id,
			exitLocation: { idProfile: String(profileId), titlePossession: active.title,
				typePossession: active.type, cellKeyPossession: active.cellKey },
			placeArrival: { idProfile: targetProfileId, titlePossession: title,
				typePossession: target.monsterId ? 'Monster' : 'Ownership', cellKeyPossession: targetCell },
		};
		profile.missions.push(mission);
		this.profiles._internal.persistContext(context);
		this.wakeResearch(profileId,false);
		return { success: true, mission, missions: profile.missions,
			buildings: context.buildingManager.getPlayerBuildings() };
	}

	private getMonsterBattleArmy(troops: MonsterTroops): BattleUnit[] {
		return Object.entries(troops).flatMap(([type, count]) => {
			if (count <= 0) return [];
			const stats = getCombatUnitPublicStats(
				{ unitType: type, total: count, alive: count, trainingInProgress: 0 },
				{}
			);
			if (!stats) return [];
			return [{ type, count, hp: stats.health, defense: stats.defense, attack: stats.attack }];
		});
	}

	private getMonsterTroops(army: BattleUnit[]): MonsterTroops {
		const troops: MonsterTroops = { porter: 0, warrior: 0, horseman: 0, archer: 0, flying: 0 };
		for (const unit of army) {
			switch (unit.type) {
				case 'porter': troops.porter = unit.count; break;
				case 'warrior': troops.warrior = unit.count; break;
				case 'horseman': troops.horseman = unit.count; break;
				case 'archer': troops.archer = unit.count; break;
				case 'flying': troops.flying = unit.count; break;
			}
		}
		return troops;
	}

	private getArmyCarryingCapacity(
		army: BattleUnit[],
		science: Record<string, number>
	): number {
		return army.reduce((total, unit) => {
			const stats = getCombatUnitPublicStats(
				{ unitType: unit.type, total: unit.count, alive: unit.count, trainingInProgress: 0 },
				science
			);
			return total + Math.max(0, Math.floor(stats?.capacity ?? 0)) * unit.count;
		}, 0);
	}

	private emptyLoot(): Record<ResourceType, number> {
		return {
			[ResourceType.Gold]: 0,
			[ResourceType.Wood]: 0,
			[ResourceType.Ore]: 0,
		};
	}

	private createLootResources(amount: number): PlayerResources {
		const now = Date.now();
		const resource = () => ({
			count: amount,
			productionPerHour: 0,
			maxCapacity: amount,
			lastUpdated: now,
		});
		return {
			[ResourceType.Gold]: resource(),
			[ResourceType.Wood]: resource(),
			[ResourceType.Ore]: resource(),
		};
	}

	private transferLoot(
		capacity: number,
		targetResources: PlayerResources,
		attackerResources: ResourceManager | undefined,
		targetResourceManager?: ResourceManager
	): Record<ResourceType, number> {
		const loot = this.emptyLoot();
		let remainingCapacity = Math.max(0, Math.floor(capacity));
		const resourceTypes = Object.values(ResourceType);
		const available = resourceTypes.reduce((result, type) => {
			result[type] = Math.max(0, Math.floor(targetResources[type]?.count ?? 0));
			return result;
		}, this.emptyLoot());

		while (remainingCapacity > 0) {
			const activeTypes = resourceTypes.filter((type) => loot[type] < available[type]);
			if (activeTypes.length === 0) break;

			const share = Math.max(1, Math.floor(remainingCapacity / activeTypes.length));
			let distributed = 0;
			for (const type of activeTypes) {
				const amount = Math.min(share, available[type] - loot[type], remainingCapacity);
				loot[type] += amount;
				remainingCapacity -= amount;
				distributed += amount;
				if (remainingCapacity === 0) break;
			}
			if (distributed === 0) break;
		}

		const now = Date.now();
		for (const type of resourceTypes) {
			const amount = loot[type];
			if (amount <= 0) continue;
			// Mission loot is carried by the returning army, not placed in the city's warehouse yet.
			attackerResources?.addLoot(type, amount);
			if (targetResourceManager) {
				targetResourceManager.updateResource(type, -amount);
			} else {
				targetResources[type].count -= amount;
				targetResources[type].lastUpdated = now;
			}
		}

		return loot;
	}

	private applyBattleLosses(
		buildings: PlayerBuilding[],
		army: BattleUnit[],
		losses: number[],
		manager?: BuildingManager
	): void {
		army.forEach((unit, index) => {
			let remaining = losses[index];
			for (const building of buildings) {
				if (!remaining) break;
				if (building.combatUnits?.unitType !== unit.type) continue;
				const stored = (manager?.getPlayerBuilding(building.id) ?? building).combatUnits;
				if (!stored) continue;
				const killed = Math.min(remaining, stored.alive);
				stored.alive -= killed;
				remaining -= killed;
			}
		});
	}

	public spyMonster(
		profileId: number,
		monster: MonsterDetails,
		spiesCount?: number
	): any {
		const attacker = this.profiles.getProfile(profileId);
		if (!attacker) return { success: false, error: 'Profile not found' };

		const spyRange = getSpecialSpyGuildSpyRange(
			this.profiles
				.getContext(profileId)
				.scienceManager.getCompletedScienceLevels()
		);
		const nearestDistance = this.getNearestBigCellDistanceToPossession(
			attacker,
			monster.cell_key
		);
		if (nearestDistance === null) {
			return {
				success: false,
				error: 'Владение для отправки шпионов не найдено',
			};
		}
		if (nearestDistance > spyRange) {
			return {
				success: false,
				error: `Цель слишком далеко для шпионажа. Дальность: ${spyRange}`,
			};
		}

		const availableSpies = this.profiles
			.getBuildingManager(profileId)
			.getPlayerBuildings()
			.reduce((total, building) => total + (building.spies?.aliveSpies ?? 0), 0);
		const selectedSpies =
			typeof spiesCount === 'number' ? Math.floor(spiesCount) : availableSpies;
		if (!Number.isInteger(selectedSpies) || selectedSpies <= 0) {
			return { success: false, error: 'Не выбраны шпионы' };
		}
		if (selectedSpies > availableSpies) {
			return {
				success: false,
				error: `Недостаточно шпионов. Доступно: ${availableSpies}`,
			};
		}

		const level = Math.max(1, Math.min(5, Math.floor(monster.level)));
		const resourceAmount = level * 1000;
		const now = Date.now();
		const targetTitle = `Логово [${level}]`;
		const targetPossession = {
			id: monster.id,
			title: targetTitle,
			cellKey: monster.cell_key,
		};
		const resource = {
			count: resourceAmount,
			productionPerHour: 0,
			maxCapacity: resourceAmount,
			lastUpdated: now,
		};
		const monsterTroopStats = Object.keys(monster.troops).reduce(
			(stats, unitType) => {
				const unitStats = getCombatUnitPublicStats(
					{
						unitType,
						total: 0,
						alive: 0,
						trainingInProgress: 0,
					},
					{}
				);
				if (unitStats) stats[unitType] = unitStats;
				return stats;
			},
			{} as Record<
				string,
				NonNullable<NonNullable<PlayerBuilding['combatUnits']>['stats']>
			>
		);

		return {
			success: true,
			spySuccess: true,
			availableSpies,
			selectedSpies,
			defenderShadowGuards: 0,
			requiredSpies: 0,
			report: {
				targetTitle,
				targetCellKey: monster.cell_key,
				spiesBefore: selectedSpies,
				spiesLost: 0,
				spiesAfter: selectedSpies,
				shadowGuardsBefore: 0,
				shadowGuardsLost: 0,
				shadowGuardsAfter: 0,
			},
			buildings: this.profiles.getBuildingManager(profileId).getPlayerBuildings(),
			targetSnapshot: {
				resources: {
					[ResourceType.Gold]: { ...resource },
					[ResourceType.Wood]: { ...resource },
					[ResourceType.Ore]: { ...resource },
				},
				people: {
					count: 0,
					totalCount: 0,
					workersOccupied: 0,
					buildersOccupied: 0,
					productionPerHour: 0,
					maxCapacity: 0,
				},
				buildings: [],
				availableBuildings: [],
				mainBuildingLvl: level,
				possession: targetPossession,
				timestamp: now,
				readOnly: true,
				isMonster: true,
				monsterId: monster.id,
				monsterTroops: { ...monster.troops },
				monsterTroopStats,
			},
			targetPossession,
		};
	}

	public startCellResearch(profileId: number, cellKey: string, speedMode = 'fast'): any {
		if (typeof cellKey !== 'string' || cellKey.trim().length === 0) return { success: false, error: 'cellKey is required' };
		const profile = this.profiles.getProfile(profileId);
		if (!profile) return { success: false, error: 'Profile not found' };
		const ctx = this.profiles.getContext(profileId);
		if (profile.missions.length >= getMaxPlayerMissions(ctx.scienceManager.getCompletedScienceLevels())) {
			return { success: false, error: 'Достигнут лимит миссий' };
		}
		if (this.isCellOccupied(cellKey)) return { success: false, error: 'Клетка уже занята' };
		const target = this.findMapSubCell(cellKey);
		if (!target) return { success: false, error: 'Клетка не найдена' };
		try {
			const monster = currentMonsterCells(true).get(cellKey);
			if (monster && isMonsterDiscovered(profile, monster))
				return { success: false, error: 'Владение монстров уже обнаружено' };
		} catch {
			return { success: false, error: 'Данные карты временно недоступны' };
		}
		if (profile.missions.some(m => m.placeArrival.cellKeyPossession === cellKey)) {
			return { success: false, error: 'Эта клетка уже исследуется' };
		}
		const active = profile.possessions.find(p => p.active) ?? profile.possessions[0];
		const available = freeResearchersByBuilding(ctx);
		const source = [...available].find(([item,count]) => item.possession.id === active?.id && count > 0)?.[0];
		if (!source) return { success: false, error: 'Нет доступных исследователей' };
		const mission = this.appendResearchMission(profileId, source.origin, source.possession, cellKey, target.terrain,
			isResearchSpeed(speedMode) ? speedMode : 'fast');
		try { this.profiles.persistResearchContext(ctx); }
		catch(error) { profile.missions=profile.missions.filter(m=>m!==mission); throw error; }
		this.wakeResearch(profileId,false);
		return { success: true, mission, missions: profile.missions, gameState: this.getGameState(profileId) };
	}

	/** One shared dispatch implementation for manual and automatic missions. */
	private appendResearchMission(profileId: number, origin: ResearchOrigin,
		possession: playerProfile['possessions'][number], cellKey: string, terrain: string,
		speedMode: ResearchSpeed, auto?: ResearchAutoConfig): playerMission {
		const ctx = this.profiles.getContext(profileId);
		const speedConfig = RESEARCH_SPEEDS[speedMode];
		const deathChanceReduction = getSpecialFieldResearchDeathChanceReduction(ctx.scienceManager.getCompletedScienceLevels());
		const distanceCells = this.getCellDistance(possession.cellKey, cellKey);
		const baseGetThereTime = Math.max(60, distanceCells * SECONDS_PER_CELL_AT_FULL_SPEED);
		const timeMultiplier = getTargetMissionMultiplier('CellResearch');
		const getThereTime = Math.round(baseGetThereTime / speedConfig.speedMultiplier * timeMultiplier);
		const returnTime = getThereTime;
		const startedAt = Date.now();
		const arrivalAt = startedAt + getThereTime * 1000;
		const returnAt = startedAt + (getThereTime + returnTime) * 1000;
		const mission: playerMission = {
			target:'CellResearch', timeMultiplier, baseGetThereTimeSec:baseGetThereTime,
			baseReturnTimeSec:baseGetThereTime, speedMode,
			deathChance:Math.max(0,speedConfig.deathChance-deathChanceReduction),
			researchId:randomUUID(), researchOrigin:origin, researchAutoPassId:auto?.passId,
			arrivalResolved:false, startedAt, arrivalAt, returnAt,
			timeRemaining:String(getThereTime+returnTime), getThereTime:String(getThereTime), returnTime:String(returnTime),
			exitLocation:{
				idProfile:String(profileId), titlePossession:possession.title,
				typePossession:possession.type, cellKeyPossession:possession.cellKey,
			},
			placeArrival:{ idProfile:'', titlePossession:'Клетка', typePossession:terrain, cellKeyPossession:cellKey },
		};
		ctx.profile.missions.push(mission);
		return mission;
	}

	public getResearchAuto(profileId: number): any {
		return {...researchAutoState(this.profiles.getContext(profileId),this.loadMapData()),schedulerAvailable:this.researchScheduler.available};
	}

	public setResearchAuto(profileId:number,request:unknown):any {
		const ctx=this.profiles.getContext(profileId);
		const map=this.loadMapData();
		const previous=ctx.profile.autoResearch===undefined?undefined:structuredClone(ctx.profile.autoResearch);
		const error=changeResearchAuto(ctx,map,request);
		if (error) return {success:false,error};
		try { this.profiles.persistResearchContext(ctx); }
		catch(error) { ctx.profile.autoResearch=previous; throw error; }
		// Rust dispatches the first due job. A stopped final config still sends
		// a delete/reschedule intent, since dispatched missions are not cancelled.
		this.researchScheduler.notify(profileId,true);
		return {success:true,data:{...researchAutoState(ctx,map),schedulerAvailable:this.researchScheduler.available}};
	}

	private occupiedResearchCells():Set<string> {
		const now=Date.now();
		if (this.researchOccupiedCache && this.researchOccupiedCache.expires>now) return this.researchOccupiedCache.cells;
		const cells=new Set(loadProfilesStrict().profiles.flatMap(p=>(p.possessions??[]).map(city=>city.cellKey)));
		this.researchOccupiedCache={expires:now+30000,cells};
		return cells;
	}
	private dispatchResearchAuto(profileId:number,map:MapData,monsters:ReturnType<typeof currentMonsterCells>):boolean {
		const ctx=this.profiles.getContext(profileId);
		if (!hasActiveResearchAuto(ctx.profile)) return false;
		const knownMonsterAt = (key:string) => {
			const monster=monsters.get(key);
			return !!monster && isMonsterDiscovered(ctx.profile,monster);
		};
		return scheduleResearch(ctx,map,this.occupiedResearchCells(),knownMonsterAt,(item,cell,key,cfg)=>{
			this.appendResearchMission(profileId,item.origin,item.possession,key,cell.terrain,cfg.speedMode,cfg);
			return true;
		});
	}

	/** One leased due event; no broad game-state poll or countdown writes. */
	public processResearchJob(profileId:number):number|null {
		let profile=this.getProfile(profileId);
		if (!profile) {
			const stored=loadProfilesStrict().profiles.find(p=>p.id===profileId);
			if (!stored||!needsResearchJob(stored)) return null;
			this.createProfile(stored);
			profile=this.getProfile(profileId);
		}
		if (!profile) return null;
		const ctx=this.profiles.getContext(profileId);
		const now=Date.now();
		let changed=this.researchDirty.has(profileId);
		let mapUnavailable=false;
		const previousReports=new Set(profile.pendingInboxReports??[]);
		try {
			changed=this.profiles.processResearchEvents(ctx,now)||changed;
			deferResearchDelivery(profile,previousReports);
			if (hasActiveResearchAuto(profile)) {
				changed=this.profiles.prepareResearchBuildings(ctx)||changed;
				const science=ctx.scienceManager.getScience();
				const savedStudy=profile.science?.activeStudy;
				const currentStudy=science.activeStudy;
				if (JSON.stringify(profile.science?.completedScienceLevels??{})!==JSON.stringify(science.completedScienceLevels) ||
					(savedStudy?.scienceId??null)!==(currentStudy?.scienceId??null) ||
					(savedStudy?.level??null)!==(currentStudy?.level??null) ||
					Math.abs((savedStudy?.finishAt??0)-(currentStudy?.finishAt??0))>1000) changed=true;
				// Preserve the pre-existing ability to release a battle slot for a
				// waiting auto job offline, but do not assign battle-only profiles to Rust.
				for (const mission of profile.missions) if (mission.target==='Battle'&&Number.isFinite(mission.returnAt)) {
					mission.timeRemaining=String(Math.max(0,Math.ceil((mission.returnAt!-now)/1000)));
				}
				this.processBattleMissions(profileId);
				const map=this.loadMapData();
				if (map) {
					let monsters:ReturnType<typeof currentMonsterCells>|undefined;
					try { monsters=currentMonsterCells(true); }
					catch { mapUnavailable=true; }
					if (monsters) changed=this.dispatchResearchAuto(profileId,map,monsters)||changed;
				} else mapUnavailable=true;
			}
			if (changed) {
				this.researchDirty.add(profileId);
				this.profiles.persistResearchContext(ctx);
				commitResearchDelivery(profile);
				this.researchDirty.delete(profileId);
			}
			const next=nextResearchDueAt(profile,false,Date.now());
			return mapUnavailable?Math.min(next??Number.MAX_SAFE_INTEGER,Date.now()+RESEARCH_WAIT_MS):next;
		} catch(error) {
			// A failed strict save must not delete the job or deliver unsaved reports.
			deferResearchDelivery(profile,previousReports);
			this.researchDirty.add(profileId);
			throw error;
		}
	}

	// ====== resources ======
	public updateResource(
		profileId: number,
		type: ResourceType,
		amount: number
	): any {
		return this.resources.updateResource(profileId, type, amount);
	}

	public getResourceManager(profileId: number): ResourceManager {
		return this.resources.getResourceManager(profileId);
	}

	public selectScience(profileId: number, scienceId: string): any {
		const result=this.profiles.selectScience(profileId, scienceId);
		if (result.success) this.wakeResearch(profileId);
		return result;
	}

	public setStorageAllocation(profileId: number, possessionId: number, allocation: StorageAllocation) {
		return this.profiles.setStorageAllocation(profileId, possessionId, allocation);
	}

	// ====== state ======
	public getGameState(profileId: number): any {
		const state = this.profiles.getGameState(profileId);
		const result=this.processBattleMissions(profileId)?this.profiles.getGameState(profileId):state;
		const profile=this.getProfile(profileId);
		if (profile && hasActiveResearchAuto(profile)) {
			const max=getMaxPlayerMissions(this.profiles.getContext(profileId).scienceManager.getCompletedScienceLevels());
			const fingerprint=JSON.stringify([profile.missions.length,max,result.buildings.filter(b=>b.buildingId===7)
				.map(b=>[b.id,b.level,b.isConstructing,b.isQueued,b.researchers?.aliveResearchers,b.researchers?.nextReadyAt])]);
			const previous=this.researchOpportunity.get(profileId);
			this.researchOpportunity.set(profileId,fingerprint);
			if (previous!==undefined && previous!==fingerprint) this.wakeResearch(profileId);
		} else this.researchOpportunity.delete(profileId);
		return result;
	}

	private processBattleMissions(profileId: number): boolean {
		const profile = this.profiles.getProfile(profileId);
		if (!profile) return false;
		let completed = false;
		for (const mission of [...profile.missions]) {
			if (mission.target !== 'Battle') continue;
			if (mission.arrivalResolved) {
				if (Number(mission.timeRemaining) <= 0) {
					completed = this.finishBattleMission(profileId, mission) || completed;
				}
				continue;
			}
			if (Number(mission.timeRemaining) > Number(mission.returnTime)) continue;
			const key = `${profileId}:${mission.startedAt}:${mission.placeArrival.cellKeyPossession}`;
			if (this.resolvingBattles.has(key)) continue;
			this.resolvingBattles.add(key);
			void this.resolveBattleMission(profileId, mission).finally(() => this.resolvingBattles.delete(key));
		}
		return completed;
	}

	private async resolveBattleMission(profileId: number, mission: playerMission): Promise<void> {
		const target = mission.battleTarget;
		const units = mission.battleUnits ?? {};
		let result: any;
		try {
			result = target?.monsterId
				? await this.resolveMonsterBattle(profileId, target.monsterId, units, true)
				: await this.resolvePossessionBattle(profileId, target?.profileId ?? 0, target?.possessionId ?? 0, units, true);
		} catch (error) {
			console.error('Ошибка выполнения боевой миссии:', error);
			result = { success: false, error: 'Не удалось провести бой' };
		}
		const profile = this.profiles.getProfile(profileId);
		if (!profile?.missions.includes(mission)) return;
		mission.arrivalResolved = true;
		mission.battleReport = result.success
			? { success: true, winner: result.winner, loot: result.loot, monsterDefeated: result.monsterDefeated }
			: { success: false, error: result.error };
		if (result.success) {
			mission.pendingBattleLoot = this.emptyLoot();
			for (const type of Object.values(ResourceType)) {
				const amount = result.loot?.[type];
				if (Number.isSafeInteger(amount) && amount >= 0) mission.pendingBattleLoot[type] = amount;
			}
		}
		mission.returningUnits = result.success
			? Object.fromEntries((result.attacker.after as BattleUnit[]).map((unit) => [unit.type, unit.count]))
			: units;
		const recipients: Array<{ player: playerProfile; defender: boolean }> = [{ player: profile, defender: false }];
		const defender = target?.profileId && result.success ? this.getProfile(target.profileId) : undefined;
		if (defender && defender !== profile) recipients.push({ player: defender, defender: true });
		// Snapshot the debit and the pending loot together before delivery to inbox.
		for (const { player, defender } of recipients) {
			this.profiles._internal.snapshotContext(this.profiles.getContext(player.id));
			enqueueReport(player, makeBattleReport(mission, result, defender), false);
		}
		upsertProfiles(recipients.map(({ player }) => player));
		for (const { player } of recipients) {
			void flushReports(player, () => this.getProfile(player.id) === player).catch(() => {
				// The saved outbox is retried when the owner opens battle reports.
			});
		}
		if (Number(mission.timeRemaining) <= 0) this.finishBattleMission(profileId, mission);
		this.wakeResearch(profileId,false);
	}

	private readonly blockedBattleReturns = new WeakSet<playerMission>();
	private finishBattleMission(profileId: number, mission: playerMission): boolean {
		const context = this.profiles.getContext(profileId);
		if (!mission.arrivalResolved || !context.profile.missions.includes(mission)) return false;
		// Match the departure city, even if a different possession is selected after dispatch.
		const origins = context.profile.possessions.filter(p =>
			p.cellKey === mission.exitLocation.cellKeyPossession &&
			(mission.battleOriginPossessionId === undefined || p.id === mission.battleOriginPossessionId));
		const origin = origins.length === 1 && mission.exitLocation.idProfile === String(profileId) ? origins[0] : undefined;
		const pending = mission.pendingBattleLoot;
		if (!origin || (pending && Object.values(ResourceType).some(type =>
			!origin.resources?.[type] || !Number.isFinite(origin.resources[type].count)))) {
			if (!this.blockedBattleReturns.has(mission)) {
				this.blockedBattleReturns.add(mission);
				console.warn('Возврат боевой миссии отложен: исходное владение или его ресурсы недоступны');
			}
			return false;
		}
		const managed = origin.id === context.managedPossessionId && origin.cellKey === context.managedPossessionCellKey;
		const buildings = managed
			? context.buildingManager.getPlayerBuildings()
			: origin.buildings as unknown as PlayerBuilding[];
		const getStored = (building: PlayerBuilding) => managed
			? context.buildingManager.getPlayerBuilding(building.id)?.combatUnits
			: building.combatUnits;
		for (const [type, count] of Object.entries(mission.returningUnits ?? {})) {
			let remaining = count;
			for (const [buildingId, sent] of Object.entries(mission.battleOrigins ?? {})) {
				const building = buildings.find((item) => item.id === buildingId);
				if (building?.combatUnits?.unitType !== type) continue;
				const returned = Math.min(remaining, sent);
				const stored = getStored(building);
				if (!stored) continue;
				stored.alive += returned;
				remaining -= returned;
				if (!remaining) break;
			}
			if (remaining > 0) {
				const building = buildings.find((item) => item.combatUnits?.unitType === type);
				const stored = building && getStored(building);
				if (stored) stored.alive += remaining;
			}
		}
		// Legacy arrivalResolved missions have no pending marker and were already credited.
		if (pending) {
			for (const type of Object.values(ResourceType)) {
				const amount = pending[type] ?? 0;
				if (!Number.isSafeInteger(amount) || amount <= 0) continue;
				if (managed) context.resourceManager.addLoot(type, amount);
				else {
					const resource = origin.resources[type];
					resource.count = Math.floor(resource.count) + amount;
					// Preserve the inactive city's production timestamp; adding loot does not tick production.
				}
			}
		}
		context.profile.missions = context.profile.missions.filter((item) => item !== mission);
		// One persisted profile snapshot contains both the loot credit and the removed mission.
		this.profiles._internal.persistContext(context);
		this.wakeResearch(profileId);
		return true;
	}

	private loadMapData(): MapData | null {
		try {
			const stat=fs.statSync(MAP_FILE,{bigint:true});
			const version=[stat.ino,stat.mtimeNs,stat.ctimeNs,stat.size].join(':');
			if (this.mapCache?.version===version) return this.mapCache.map;
			const map=JSON.parse(fs.readFileSync(MAP_FILE,'utf8')) as MapData;
			if (!Array.isArray(map.map)) return null;
			this.mapCache={version,map};
			return map;
		} catch {
			return null;
		}
	}

	private findMapSubCell(cellKey: string): MapSubCell | null {
		const mapData = this.loadMapData();
		if (!mapData || !Array.isArray(mapData.map)) return null;

		for (const bigCell of mapData.map) {
			for (const subCell of bigCell.subCells ?? []) {
				const fullKey = subCell.key ?? `${bigCell.key}-${subCell.innerIndex}`;
				if (fullKey === cellKey) return subCell;
			}
		}

		return null;
	}

	private isCellOccupied(cellKey: string): boolean {
		const profiles = loadProfilesSafe().profiles;

		for (const profile of profiles) {
			if (
				profile.possessions?.some((possession) => possession.cellKey === cellKey)
			) {
				return true;
			}
		}

		return false;
	}

	private parseCellKey(cellKey: string):
		| { bigX: number; bigY: number; innerIndex: number; col: number; row: number }
		| null {
		const [bigXRaw, bigYRaw, innerRaw] = cellKey.split('-').map(Number);
		if (
			!Number.isFinite(bigXRaw) ||
			!Number.isFinite(bigYRaw) ||
			!Number.isFinite(innerRaw)
		) {
			return null;
		}

		const innerIndex = Math.max(1, innerRaw);
		return {
			bigX: bigXRaw,
			bigY: bigYRaw,
			innerIndex,
			col: (innerIndex - 1) % SUB_COLS,
			row: Math.floor((innerIndex - 1) / SUB_COLS),
		};
	}

	private getCellDistance(fromCellKey: string, toCellKey: string): number {
		const from = this.parseCellKey(fromCellKey);
		const to = this.parseCellKey(toCellKey);
		if (!from || !to) return 1;

		const fromX = (from.bigX - 1) * SUB_COLS + from.col;
		const fromY = (from.bigY - 1) * SUB_ROWS + from.row;
		const toX = (to.bigX - 1) * SUB_COLS + to.col;
		const toY = (to.bigY - 1) * SUB_ROWS + to.row;

		return Math.max(1, Math.abs(fromX - toX) + Math.abs(fromY - toY));
	}

	private getBigCellDistance(fromCellKey: string, toCellKey: string): number | null {
		const from = this.parseCellKey(fromCellKey);
		const to = this.parseCellKey(toCellKey);
		if (!from || !to) return null;

		return Math.max(Math.abs(from.bigX - to.bigX), Math.abs(from.bigY - to.bigY));
	}

	private getNearestBigCellDistanceToPossession(
		profile: playerProfile,
		targetCellKey: string
	): number | null {
		const distances = (profile.possessions ?? [])
			.map((possession) =>
				this.getBigCellDistance(possession.cellKey, targetCellKey)
			)
			.filter((distance): distance is number => distance !== null);

		if (distances.length === 0) return null;
		return Math.min(...distances);
	}
}

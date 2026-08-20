// src/services/GameService.ts
import fs from 'fs';
import path from 'path';
import { ProfileService } from './ProfileService';
import { BuildingService } from './BuildingService';
import { ResourceService } from './ResourceService';
import type { playerProfile } from '../types/playerProfile.types';
import { BuildingLocation, BuildingType } from '../types/buildings.types';
import { ResourceType } from '../types/resources.types';
import { BuildingManager } from '../core/BuildingManager';
import { ResourceManager } from '../core/ResourceManager';
import { getMaxPlayerMissions, getTargetMissionMultiplier } from '../domain/missions';
import { loadProfilesSafe, upsertProfile } from '../storage/profiles.store';
import type { playerMission } from '../types/missions.types';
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
	map: MapBigCell[];
};

export class GameService {
	private readonly profiles = new ProfileService();
	private readonly buildings = new BuildingService(this.profiles);
	private readonly resources = new ResourceService(this.profiles);

	// ====== profiles ======
	public createProfile(profile: playerProfile): void {
		this.profiles.createProfile(profile);
	}

	public getProfile(profileId: number): playerProfile | undefined {
		return this.profiles.getProfile(profileId);
	}

	public removeProfile(profileId: number): void {
		this.profiles.removeProfile(profileId);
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
		return this.buildings.upgradeBuilding(profileId, buildingId);
	}

	public deleteBuilding(profileId: number, buildingId: string): any {
		return this.buildings.deleteBuilding(profileId, buildingId);
	}

	public completeBuilding(profileId: number, buildingId: string): any {
		return this.buildings.completeBuilding(profileId, buildingId);
	}

	public getBuildingManager(profileId: number): BuildingManager {
		return this.profiles.getBuildingManager(profileId);
	}

	public orderResearchers(
		profileId: number,
		buildingId: string,
		count: number
	): any {
		return this.buildings.orderResearchers(profileId, buildingId, count);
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
			targetPossession,
		};
	}

	public startCellResearch(
		profileId: number,
		cellKey: string,
		speedMode = 'fast'
	): any {
		if (typeof cellKey !== 'string' || cellKey.trim().length === 0) {
			return { success: false, error: 'cellKey is required' };
		}

		const profile = this.profiles.getProfile(profileId);
		if (!profile) return { success: false, error: 'Profile not found' };

		if (!Array.isArray(profile.missions)) profile.missions = [];

		const maxMissions = getMaxPlayerMissions();
		if (profile.missions.length >= maxMissions) {
			return { success: false, error: 'Достигнут лимит миссий' };
		}

		if (this.isCellOccupied(cellKey)) {
			return { success: false, error: 'Клетка уже занята' };
		}

		if (this.getFreeResearchers(profileId) <= 0) {
			return { success: false, error: 'Нет доступных исследователей' };
		}

		const targetCell = this.findMapSubCell(cellKey);
		if (!targetCell) {
			return { success: false, error: 'Клетка не найдена' };
		}

		if (
			profile.missions.some(
				(mission) => mission.placeArrival.cellKeyPossession === cellKey
			)
		) {
			return { success: false, error: 'Эта клетка уже исследуется' };
		}

		const activePossession =
			profile.possessions?.find((possession) => possession.active) ??
			profile.possessions?.[0];

		if (!activePossession) {
			return { success: false, error: 'Активное владение не найдено' };
		}

		const speedConfig = RESEARCH_SPEEDS[speedMode] ?? RESEARCH_SPEEDS.fast;
		const deathChanceReduction = getSpecialFieldResearchDeathChanceReduction(
			this.profiles
				.getContext(profileId)
				.scienceManager.getCompletedScienceLevels()
		);
		const distanceCells = this.getCellDistance(activePossession.cellKey, cellKey);
		const baseGetThereTime = Math.max(
			60,
			distanceCells * SECONDS_PER_CELL_AT_FULL_SPEED
		);
		const timeMultiplier = getTargetMissionMultiplier('CellResearch');
		const getThereTime = Math.round(
			(baseGetThereTime / speedConfig.speedMultiplier) * timeMultiplier
		);
		const returnTime = getThereTime;
		const startedAt = Date.now();
		const arrivalAt = startedAt + getThereTime * 1000;
		const returnAt = startedAt + (getThereTime + returnTime) * 1000;

		const mission: playerMission = {
			target: 'CellResearch',
			timeMultiplier,
			baseGetThereTimeSec: baseGetThereTime,
			baseReturnTimeSec: baseGetThereTime,
			speedMode,
			deathChance: Math.max(0, speedConfig.deathChance - deathChanceReduction),
			arrivalResolved: false,
			startedAt,
			arrivalAt,
			returnAt,
			timeRemaining: String(getThereTime + returnTime),
			getThereTime: String(getThereTime),
			returnTime: String(returnTime),
			exitLocation: {
				idProfile: String(profile.id),
				titlePossession: activePossession.title,
				typePossession: activePossession.type,
				cellKeyPossession: activePossession.cellKey,
			},
			placeArrival: {
				idProfile: '',
				titlePossession: 'Клетка',
				typePossession: targetCell.terrain,
				cellKeyPossession: cellKey,
			},
		};

		profile.missions.push(mission);
		upsertProfile(profile);

		return {
			success: true,
			mission,
			missions: profile.missions,
			gameState: this.getGameState(profileId),
		};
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
		return this.profiles.selectScience(profileId, scienceId);
	}

	// ====== state ======
	public getGameState(profileId: number): any {
		return this.profiles.getGameState(profileId);
	}

	private loadMapData(): MapData | null {
		try {
			if (!fs.existsSync(MAP_FILE)) return null;
			return JSON.parse(fs.readFileSync(MAP_FILE, 'utf-8')) as MapData;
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

	private getFreeResearchers(profileId: number): number {
		const aliveResearchers = this.profiles
			.getBuildingManager(profileId)
			.getPlayerBuildings()
			.filter((building) => building.type === BuildingType.Special)
			.reduce(
				(total, building) => total + (building.researchers?.aliveResearchers ?? 0),
				0
			);

		const busyResearchers =
			this.profiles
				.getProfile(profileId)
				?.missions.filter((mission) => mission.target === 'CellResearch').length ??
			0;

		return Math.max(0, aliveResearchers - busyResearchers);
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

// src/domain/profile.ensure.ts

import { GameService } from '../services/GameService';
import { MapService } from '../services/MapService';

import {
	PlayerRace,
	Possession,
	Teraine,
	TypePossession,
	playerProfile,
} from '../types/playerProfile.types';

import { getVarsResource } from '../config/resource/loader';
import { normalizeProfileMissions } from './missions';
import { loadUsersSafe } from '../storage/users.store';
import { loadProfilesSafe, upsertProfile } from '../storage/profiles.store';

/**
 * Гарантируем, что у игрока ровно одно активное поселение.
 * По умолчанию активным считается первое в массиве.
 */
function normalizePossessionsActive(profile: playerProfile): boolean {
	const possessions = profile.possessions;
	if (!Array.isArray(possessions) || possessions.length === 0) return false;

	let activeIndex = possessions.findIndex((p) => p.active === true);
	if (activeIndex < 0) activeIndex = 0;

	let changed = false;
	for (let i = 0; i < possessions.length; i += 1) {
		const next = i === activeIndex;
		if (possessions[i].active !== next) {
			possessions[i].active = next;
			changed = true;
		}
	}

	return changed;
}

function normalizeExploredCells(profile: playerProfile): boolean {
	if (!Array.isArray(profile.exploredCells)) {
		profile.exploredCells = [];
		return true;
	}

	const unique = Array.from(
		new Set(
			profile.exploredCells.filter(
				(k): k is string => typeof k === 'string' && k.length > 0
			)
		)
	);

	if (
		unique.length !== profile.exploredCells.length ||
		unique.some((k, i) => k !== profile.exploredCells[i])
	) {
		profile.exploredCells = unique;
		return true;
	}

	return false;
}
/**
 * Фабрика ensureProfileInMemory
 */
export function ensureProfileInMemoryFactory(gameService: GameService) {
	return function ensureProfileInMemory(profileId: number): boolean {
		// Уже есть в памяти
		if (gameService.getProfile(profileId)) return true;

		// Пробуем загрузить из profiles.json
		const profilesData = loadProfilesSafe();
		const stored = profilesData.profiles.find((p) => p.id === profileId);
		if (stored) {
			const activeChanged = normalizePossessionsActive(stored);
			const exploredChanged = normalizeExploredCells(stored);
			const missionsChanged = normalizeProfileMissions(stored);
			const changed = activeChanged || exploredChanged || missionsChanged;
			if (changed) upsertProfile(stored);
			gameService.createProfile(stored);
			return true;
		}

		// Если нет — создаём новый профиль
		const usersData = loadUsersSafe();
		const user = usersData.users.find((u) => u.id === profileId);
		if (!user) return false;

		const mapService = new MapService();
		const cellData = mapService.assignCell();
		if (!cellData) return false;

		const terrain = (Teraine[cellData.terrain as keyof typeof Teraine] ??
			Teraine.Forest) as Teraine;

		const profile = buildDefaultProfile(
			user.id,
			user.race,
			cellData.key,
			terrain,
			cellData.cellsCount
		);

		gameService.createProfile(profile);
		upsertProfile(profile);
		return true;
	};
}

/**
 * Создание дефолтного профиля
 */
function buildDefaultProfile(
	userId: number,
	race: PlayerRace,
	cellKey: string,
	terrain: Teraine,
	cellsCount: number
): playerProfile {
	const now = Date.now();
	const { resource } = getVarsResource();

	const possession: Possession = {
		id: 1,
		title: 'Поселение',
		active: true,
		type: TypePossession.Ownership,
		numberOfCells: cellsCount,
		mainBuildingLvl: 1,
		teraine: terrain,
		buildings: [],
		cellKey,
		people: {
			count: resource.basePeople,
			totalCount: resource.basePeople,
			workersOccupied: 0,
			buildersOccupied: 0,
			productionPerHour: resource.basePeopleProductionPerHour,
			maxCapacity: resource.basePeopleMaxCapacity,
			lastUpdated: now,
		},
		resources: {
			ore: {
				count: resource.baseOre,
				productionPerHour: resource.baseOreProductionPerHour,
				maxCapacity: 0,
				lastUpdated: now,
			},
			gold: {
				count: resource.baseGold,
				productionPerHour: resource.baseGoldProductionPerHour,
				maxCapacity: 0,
				lastUpdated: now,
			},
			wood: {
				count: resource.baseWood,
				productionPerHour: resource.baseWoodProductionPerHour,
				maxCapacity: 0,
				lastUpdated: now,
			},
		},
	};

	return {
		id: userId,
		race,
		rating: 0,
		availableBuildings: [],
		missions: [],
		possessions: [possession],
		exploredCells: [],
	};
}


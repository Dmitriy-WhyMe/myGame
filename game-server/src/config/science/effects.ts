import fs from 'fs';
import path from 'path';
import { ResourceType } from '../../types/resources.types';
import {
	CombatUnitStats,
	getCombatUnitStatsForScienceLevel,
} from '../units/loader';

const SCIENCE_TREE_FILE = path.resolve(
	__dirname,
	'../../data/scienceTree.json'
);

export const SCIENCE_EFFECTS = {
	cityConstructionSpeed: {
		scienceId: 'city-construction-speed',
	},
	cityBuildingQueue: {
		scienceId: 'city-building-queue',
		additionalSlotsByLevel: {
			1: 1,
			2: 2,
			3: 3,
		} as Record<number, number>,
	},
	citySettlementConstruction: {
		scienceId: 'city-settlement-construction',
		requiredLevel: 1,
		productionBonusByLevel: {
			2: 0.1,
			3: 0.2,
			4: 0.3,
		} as Record<number, number>,
	},
	economicResourceProduction: {
		[ResourceType.Gold]: {
			scienceId: 'economic-merchantship',
			bonusByLevel: {
				1: 0.03,
				2: 0.06,
			} as Record<number, number>,
		},
		[ResourceType.Wood]: {
			scienceId: 'economic-woodworking',
			bonusByLevel: {
				1: 0.03,
				2: 0.06,
			} as Record<number, number>,
		},
		[ResourceType.Ore]: {
			scienceId: 'economic-ore-sorting',
			bonusByLevel: {
				1: 0.03,
				2: 0.06,
			} as Record<number, number>,
		},
	},
	economicWarehouseLogistics: {
		scienceId: 'economic-warehouse-logistics',
	},
	specialResearchConstruction: {
		scienceId: 'special-research-construction',
		requiredLevel: 1,
	},
	specialSpyGuildConstruction: {
		scienceId: 'special-spy-guild',
		requiredLevel: 1,
		spyRangeByLevel: {
			1: 1,
			2: 2,
			3: 3,
			4: 4,
			5: 5,
		} as Record<number, number>,
	},
	specialShadowGuardConstruction: {
		scienceId: 'special-shadow-guard',
		requiredLevel: 1,
	},
	combatPorterCampConstruction: {
		scienceId: 'combat-porter-camp',
		requiredLevel: 1,
	},
	combatWarriorBarracksConstruction: {
		scienceId: 'combat-warrior-barracks',
		requiredLevel: 1,
	},
	combatHorsemanCampConstruction: {
		scienceId: 'combat-horseman-camp',
		requiredLevel: 1,
	},
	combatArcherCampConstruction: {
		scienceId: 'combat-archer-camp',
		requiredLevel: 1,
	},
	combatFlyingCampConstruction: {
		scienceId: 'combat-flying-camp',
		requiredLevel: 1,
	},
	specialFieldResearch: {
		scienceId: 'special-field-research',
		deathChanceReductionByLevel: {
			1: 1,
			2: 2,
		} as Record<number, number>,
	},
	specialMissionCapacity: {
		scienceId: 'special-mission-capacity',
		additionalMissionsByLevel: {
			1: 5,
			2: 10,
			3: 15,
			4: 20,
			5: 25,
			6: 30,
			7: 35,
		} as Record<number, number>,
	},
};

function getConfiguredValueForCompletedLevel(
	valuesByLevel: Record<number, number>,
	completedLevel: number
): number {
	const configuredLevel = Object.keys(valuesByLevel)
		.map(Number)
		.filter((level) => level <= completedLevel)
		.sort((a, b) => b - a)[0];

	return configuredLevel ? valuesByLevel[configuredLevel] : 0;
}

function getScienceEffectPercentByLevel(
	scienceId: string,
	completedLevel: number
): number {
	const scienceTree = loadScienceTree();
	const science = scienceTree
		.flatMap((branch) => branch.sciences ?? [])
		.find((item) => item.id === scienceId);
	if (!science) return 0;

	const levelData = (science.levels ?? [])
		.filter((level) => level.level <= completedLevel)
		.sort((a, b) => b.level - a.level)[0];
	if (!levelData) return 0;

	const effectText = (levelData.effects ?? []).find((effect) =>
		/[+-]\d+(?:[.,]\d+)?%/.test(effect)
	);
	if (!effectText) return 0;

	const match = effectText.match(/([+-]\d+(?:[.,]\d+)?)%/);
	if (!match) return 0;

	return Math.abs(Number(match[1].replace(',', '.'))) / 100;
}

type ScienceTreeBranch = {
	sciences?: Array<{
		id?: string;
		levels?: Array<{
			level: number;
			effects?: string[];
		}>;
	}>;
};

function loadScienceTree(): ScienceTreeBranch[] {
	try {
		const parsed = JSON.parse(fs.readFileSync(SCIENCE_TREE_FILE, 'utf-8'));
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

export function getCityConstructionSpeedMultiplier(
	completedScienceLevels: Record<string, number>
): number {
	const { scienceId } = SCIENCE_EFFECTS.cityConstructionSpeed;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;
	const timeReduction = getScienceEffectPercentByLevel(
		scienceId,
		completedLevel
	);

	return 1 / Math.max(0.01, 1 - timeReduction);
}

export function getCityBuildingQueueAdditionalSlots(
	completedScienceLevels: Record<string, number>
): number {
	const { scienceId, additionalSlotsByLevel } =
		SCIENCE_EFFECTS.cityBuildingQueue;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;

	return getConfiguredValueForCompletedLevel(
		additionalSlotsByLevel,
		completedLevel
	);
}

export function hasCitySettlementConstruction(
	completedScienceLevels: Record<string, number>
): boolean {
	const { scienceId, requiredLevel } =
		SCIENCE_EFFECTS.citySettlementConstruction;

	return (completedScienceLevels[scienceId] ?? 0) >= requiredLevel;
}

export function getCitySettlementProductionMultiplier(
	completedScienceLevels: Record<string, number>
): number {
	const { scienceId, productionBonusByLevel } =
		SCIENCE_EFFECTS.citySettlementConstruction;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;
	const bonus = getConfiguredValueForCompletedLevel(
		productionBonusByLevel,
		completedLevel
	);

	return 1 + bonus;
}

export function getEconomicResourceProductionMultiplier(
	completedScienceLevels: Record<string, number>,
	resourceType: ResourceType
): number {
	const effect = SCIENCE_EFFECTS.economicResourceProduction[resourceType];
	const completedLevel = completedScienceLevels[effect.scienceId] ?? 0;
	const bonus = getConfiguredValueForCompletedLevel(
		effect.bonusByLevel,
		completedLevel
	);

	return 1 + bonus;
}

export function getEconomicWarehouseCapacityMultiplier(
	completedScienceLevels: Record<string, number>
): number {
	const { scienceId } = SCIENCE_EFFECTS.economicWarehouseLogistics;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;
	const bonus = getScienceEffectPercentByLevel(
		scienceId,
		completedLevel
	);

	return 1 + bonus;
}

export function hasSpecialResearchConstruction(
	completedScienceLevels: Record<string, number>
): boolean {
	const { scienceId, requiredLevel } =
		SCIENCE_EFFECTS.specialResearchConstruction;

	return (completedScienceLevels[scienceId] ?? 0) >= requiredLevel;
}

export function hasSpecialSpyGuildConstruction(
	completedScienceLevels: Record<string, number>
): boolean {
	const { scienceId, requiredLevel } =
		SCIENCE_EFFECTS.specialSpyGuildConstruction;

	return (completedScienceLevels[scienceId] ?? 0) >= requiredLevel;
}

export function getSpecialSpyGuildSpyRange(
	completedScienceLevels: Record<string, number>
): number {
	const { scienceId, spyRangeByLevel } =
		SCIENCE_EFFECTS.specialSpyGuildConstruction;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;

	return Math.max(
		1,
		getConfiguredValueForCompletedLevel(spyRangeByLevel, completedLevel)
	);
}

export function hasSpecialShadowGuardConstruction(
	completedScienceLevels: Record<string, number>
): boolean {
	const { scienceId, requiredLevel } =
		SCIENCE_EFFECTS.specialShadowGuardConstruction;

	return (completedScienceLevels[scienceId] ?? 0) >= requiredLevel;
}

export function hasCombatPorterCampConstruction(
	completedScienceLevels: Record<string, number>
): boolean {
	const { scienceId, requiredLevel } =
		SCIENCE_EFFECTS.combatPorterCampConstruction;

	return (completedScienceLevels[scienceId] ?? 0) >= requiredLevel;
}

export function hasCombatWarriorBarracksConstruction(
	completedScienceLevels: Record<string, number>
): boolean {
	const { scienceId, requiredLevel } =
		SCIENCE_EFFECTS.combatWarriorBarracksConstruction;

	return (completedScienceLevels[scienceId] ?? 0) >= requiredLevel;
}

export function hasCombatHorsemanCampConstruction(
	completedScienceLevels: Record<string, number>
): boolean {
	const { scienceId, requiredLevel } =
		SCIENCE_EFFECTS.combatHorsemanCampConstruction;

	return (completedScienceLevels[scienceId] ?? 0) >= requiredLevel;
}

export function hasCombatArcherCampConstruction(
	completedScienceLevels: Record<string, number>
): boolean {
	const { scienceId, requiredLevel } =
		SCIENCE_EFFECTS.combatArcherCampConstruction;

	return (completedScienceLevels[scienceId] ?? 0) >= requiredLevel;
}

export function hasCombatFlyingCampConstruction(
	completedScienceLevels: Record<string, number>
): boolean {
	const { scienceId, requiredLevel } =
		SCIENCE_EFFECTS.combatFlyingCampConstruction;

	return (completedScienceLevels[scienceId] ?? 0) >= requiredLevel;
}

export function getCombatPorterUnitStats(
	completedScienceLevels: Record<string, number>
): CombatUnitStats {
	const { scienceId } = SCIENCE_EFFECTS.combatPorterCampConstruction;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;

	return getCombatUnitStatsForScienceLevel('porter', completedLevel);
}

export function getCombatWarriorUnitStats(
	completedScienceLevels: Record<string, number>
): CombatUnitStats {
	const { scienceId } = SCIENCE_EFFECTS.combatWarriorBarracksConstruction;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;

	return getCombatUnitStatsForScienceLevel('warrior', completedLevel);
}

export function getCombatHorsemanUnitStats(
	completedScienceLevels: Record<string, number>
): CombatUnitStats {
	const { scienceId } = SCIENCE_EFFECTS.combatHorsemanCampConstruction;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;

	return getCombatUnitStatsForScienceLevel('horseman', completedLevel);
}

export function getCombatArcherUnitStats(
	completedScienceLevels: Record<string, number>
): CombatUnitStats {
	const { scienceId } = SCIENCE_EFFECTS.combatArcherCampConstruction;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;

	return getCombatUnitStatsForScienceLevel('archer', completedLevel);
}

export function getCombatFlyingUnitStats(
	completedScienceLevels: Record<string, number>
): CombatUnitStats {
	const { scienceId } = SCIENCE_EFFECTS.combatFlyingCampConstruction;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;

	return getCombatUnitStatsForScienceLevel('flying', completedLevel);
}

export function getSpecialFieldResearchDeathChanceReduction(
	completedScienceLevels: Record<string, number>
): number {
	const { scienceId, deathChanceReductionByLevel } =
		SCIENCE_EFFECTS.specialFieldResearch;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;

	return getConfiguredValueForCompletedLevel(
		deathChanceReductionByLevel,
		completedLevel
	);
}

export function getSpecialMissionAdditionalSlots(
	completedScienceLevels: Record<string, number>
): number {
	const { scienceId, additionalMissionsByLevel } =
		SCIENCE_EFFECTS.specialMissionCapacity;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;

	return getConfiguredValueForCompletedLevel(
		additionalMissionsByLevel,
		completedLevel
	);
}

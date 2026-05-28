import fs from 'fs';
import path from 'path';
import { ResourceType } from '../../types/resources.types';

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
	specialFieldResearch: {
		scienceId: 'special-field-research',
		deathChanceReductionByLevel: {
			1: 1,
			2: 2,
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

export function getCitySettlementExtractionProductionMultiplier(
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

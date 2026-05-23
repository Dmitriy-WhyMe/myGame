export const SCIENCE_EFFECTS = {
	cityConstructionSpeed: {
		scienceId: 'city-construction-speed',
		timeReductionByLevel: {
			1: 0.05,
			2: 0.1,
		} as Record<number, number>,
	},
	cityBuildingQueue: {
		scienceId: 'city-building-queue',
		additionalSlotsByLevel: {
			1: 1,
			2: 2,
			3: 3,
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

export function getCityConstructionSpeedMultiplier(
	completedScienceLevels: Record<string, number>
): number {
	const { scienceId, timeReductionByLevel } =
		SCIENCE_EFFECTS.cityConstructionSpeed;
	const completedLevel = completedScienceLevels[scienceId] ?? 0;
	const timeReduction = getConfiguredValueForCompletedLevel(
		timeReductionByLevel,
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

export type MissionsConfig = {
	version: number;
	maxPlayerMissions: number;
	targetMultipliers: Record<string, number>;
};

export function validateMissionsConfig(input: unknown): MissionsConfig {
	if (!input || typeof input !== 'object') {
		throw new Error('Missions config is not an object');
	}

	const config = input as MissionsConfig;

	if (typeof config.version !== 'number') {
		throw new Error('Missions.version must be number');
	}

	if (typeof config.maxPlayerMissions !== 'number') {
		throw new Error('Missions.maxPlayerMissions must be number');
	}

	if (!Number.isInteger(config.maxPlayerMissions) || config.maxPlayerMissions < 0) {
		throw new Error('Missions.maxPlayerMissions must be integer >= 0');
	}

	if (
		!config.targetMultipliers ||
		typeof config.targetMultipliers !== 'object' ||
		Array.isArray(config.targetMultipliers)
	) {
		throw new Error('Missions.targetMultipliers must be object');
	}

	for (const [target, multiplier] of Object.entries(config.targetMultipliers)) {
		if (typeof target !== 'string' || target.length === 0) {
			throw new Error('Missions.targetMultipliers keys must be non-empty strings');
		}

		if (typeof multiplier !== 'number' || Number.isNaN(multiplier)) {
			throw new Error(`Missions.targetMultipliers.${target} must be number`);
		}

		if (multiplier <= 0) {
			throw new Error(
				`Missions.targetMultipliers.${target} must be greater than 0`
			);
		}
	}

	return config;
}

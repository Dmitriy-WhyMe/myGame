export type ResearchersConfig = {
	version: number;
	cityId: number;
	totalResearchers: number;
	timeMultiplier: number;
	deathMultiplier: number;
};

export function validateResearchersConfig(input: unknown): ResearchersConfig {
	if (!input || typeof input !== 'object' || Array.isArray(input)) {
		throw new Error('Researchers config is not an object');
	}

	const config = input as ResearchersConfig;

	if (typeof config.version !== 'number') {
		throw new Error('Researchers.version must be number');
	}

	if (
		typeof config.cityId !== 'number' ||
		!Number.isInteger(config.cityId) ||
		config.cityId < 0
	) {
		throw new Error('Researchers.cityId must be integer >= 0');
	}

	if (
		typeof config.totalResearchers !== 'number' ||
		!Number.isInteger(config.totalResearchers) ||
		config.totalResearchers < 0
	) {
		throw new Error('Researchers.totalResearchers must be integer >= 0');
	}

	if (
		typeof config.timeMultiplier !== 'number' ||
		Number.isNaN(config.timeMultiplier) ||
		config.timeMultiplier <= 0
	) {
		throw new Error('Researchers.timeMultiplier must be > 0');
	}

	if (
		typeof config.deathMultiplier !== 'number' ||
		Number.isNaN(config.deathMultiplier) ||
		config.deathMultiplier <= 0
	) {
		throw new Error('Researchers.deathMultiplier must be > 0');
	}

	return config;
}

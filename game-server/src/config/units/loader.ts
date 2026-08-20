import fs from 'fs';
import path from 'path';

export type CombatUnitStats = {
	unitLevel: number;
	attack: number;
	defense: number;
	health: number;
	goldCost: number;
	peopleCost: number;
	capacity: number;
};

type UnitConfig = {
	title: string;
	scienceLevels: Record<string, CombatUnitStats>;
};

type UnitsConfig = {
	units: Record<string, UnitConfig>;
};

const DEFAULT_UNIT_STATS: CombatUnitStats = {
	unitLevel: 0,
	attack: 0,
	defense: 0,
	health: 1,
	goldCost: 0,
	peopleCost: 0,
	capacity: 0,
};

const UNITS_FILE_CANDIDATES = [
	path.resolve(__dirname, '../../data/units.json'),
	path.resolve(process.cwd(), 'src/data/units.json'),
	path.resolve(process.cwd(), 'game-server/src/data/units.json'),
];

function loadUnitsConfig(): UnitsConfig {
	try {
		const filePath = UNITS_FILE_CANDIDATES.find((candidate) =>
			fs.existsSync(candidate)
		);
		if (!filePath) return { units: {} };

		const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
		if (!parsed || typeof parsed !== 'object') return { units: {} };

		const units = (parsed as Partial<UnitsConfig>).units;
		if (!units || typeof units !== 'object') return { units: {} };

		return { units };
	} catch {
		return { units: {} };
	}
}

export function getCombatUnitStatsForScienceLevel(
	unitType: string,
	completedScienceLevel: number
): CombatUnitStats {
	const config = loadUnitsConfig();
	const unit = config.units[unitType];
	if (!unit) return DEFAULT_UNIT_STATS;

	const levels = unit.scienceLevels;
	const configuredLevel = Object.keys(levels)
		.map(Number)
		.filter((level) => level <= completedScienceLevel)
		.sort((a, b) => b - a)[0];
	const firstLevel = Object.keys(levels)
		.map(Number)
		.sort((a, b) => a - b)[0];

	if (configuredLevel) return levels[String(configuredLevel)];
	if (firstLevel) return levels[String(firstLevel)];

	return DEFAULT_UNIT_STATS;
}

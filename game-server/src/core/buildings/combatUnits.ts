import { getCombatUnitStatsForScienceLevel } from '../../config/units/loader';
import type { PlayerBuilding } from '../../types/buildings.types';

const COMBAT_UNIT_SCIENCE_BY_TYPE: Record<string, string> = {
	porter: 'combat-porter-camp',
	warrior: 'combat-warrior-barracks',
	horseman: 'combat-horseman-camp',
	archer: 'combat-archer-camp',
	flying: 'combat-flying-camp',
};

export const getCombatUnitPublicStats = (
	combatUnits: NonNullable<PlayerBuilding['combatUnits']>,
	completedScienceLevels: Record<string, number>
) => {
	const scienceId = COMBAT_UNIT_SCIENCE_BY_TYPE[combatUnits.unitType];
	if (!scienceId) return undefined;

	return getCombatUnitStatsForScienceLevel(
		combatUnits.unitType,
		completedScienceLevels[scienceId] ?? 0
	);
};

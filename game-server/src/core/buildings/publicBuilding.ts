import type { PlayerBuilding } from '../../types/buildings.types';
import { getCombatUnitPublicStats } from './combatUnits';

export const toPublicBuilding = (
	playerBuilding: PlayerBuilding,
	completedScienceLevels: Record<string, number>
): PlayerBuilding => {
	const publicBuilding: PlayerBuilding = { ...playerBuilding };

	if (playerBuilding.researchers) {
		publicBuilding.researchers = {
			totalResearchers: playerBuilding.researchers.totalResearchers,
			aliveResearchers: playerBuilding.researchers.aliveResearchers,
			trainingInProgress: playerBuilding.researchers.trainingInProgress,
			nextReadyAt: playerBuilding.researchers.nextReadyAt,
		};
	}

	if (playerBuilding.spies) {
		publicBuilding.spies = {
			totalSpies: playerBuilding.spies.totalSpies,
			aliveSpies: playerBuilding.spies.aliveSpies,
			trainingInProgress: playerBuilding.spies.trainingInProgress,
			nextReadyAt: playerBuilding.spies.nextReadyAt,
		};
	}

	if (playerBuilding.shadowGuards) {
		publicBuilding.shadowGuards = {
			totalShadowGuards: playerBuilding.shadowGuards.totalShadowGuards,
			aliveShadowGuards: playerBuilding.shadowGuards.aliveShadowGuards,
			trainingInProgress: playerBuilding.shadowGuards.trainingInProgress,
			nextReadyAt: playerBuilding.shadowGuards.nextReadyAt,
		};
	}

	if (playerBuilding.combatUnits) {
		publicBuilding.combatUnits = {
			unitType: playerBuilding.combatUnits.unitType,
			total: playerBuilding.combatUnits.total,
			alive: playerBuilding.combatUnits.alive,
			trainingInProgress: playerBuilding.combatUnits.trainingInProgress,
			nextReadyAt: playerBuilding.combatUnits.nextReadyAt,
			stats: getCombatUnitPublicStats(
				playerBuilding.combatUnits,
				completedScienceLevels
			),
		};
	}

	return publicBuilding;
};

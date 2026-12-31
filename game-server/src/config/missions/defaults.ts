import { MissionsConfig } from './schema';

export const DEFAULT_MISSIONS: MissionsConfig = {
	version: 1,
	maxPlayerMissions: 10,
	targetMultipliers: {
		CellResearch: 1,
		TransportationResources: 1,
		Battle: 0.5,
	},
};

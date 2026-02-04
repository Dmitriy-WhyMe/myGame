import { VarsResource } from './shema';

export const DEFAULT_RESOURCE: VarsResource = {
	version: 1,

	resource: {
		baseOre: 10000,
		baseOreProductionPerHour: 1000,
		baseOreMultiplierProductionPerHour: 1,

		baseGold: 10000,
		baseGoldProductionPerHour: 1000,
		baseGoldMultiplierProductionPerHour: 1,

		baseWood: 10000,
		baseWoodProductionPerHour: 1000,
		baseWoodMultiplierProductionPerHour: 1,

		basePeople: 1000,
		basePeopleProductionPerHour: 50,
		basePeopleMaxCapacity: 2000,
	},

	capacity: {
		capacityAll: 50000,
		capacityAllMultiplier: 1,

		capacityOre: 10000,
		capacityGold: 10000,
		capacityWood: 30000,
	},
};

/** Базовые ресурсы и их добыча. */
export type ResourceVars = {
	/** Начальные запасы */
	baseOre: number;
	baseGold: number;
	baseWood: number;

	/** Базовая добыча в час */
	baseOreProductionPerHour: number;
	baseGoldProductionPerHour: number;
	baseWoodProductionPerHour: number;

	/** Множители добычи */
	baseOreMultiplierProductionPerHour: number;
	baseGoldMultiplierProductionPerHour: number;
	baseWoodMultiplierProductionPerHour: number;

	/** Для населения */
	basePeople: number;
	basePeopleProductionPerHour: number;
	basePeopleMaxCapacity: number;
};

/** Вместимость складов/хранилищ. */
export type CapacityVars = {
	capacityAll: number;
	capacityAllMultiplier: number;

	capacityOre: number;
	capacityGold: number;
	capacityWood: number;
};

export type VarsResource = {
	version: number;
	resource: ResourceVars;
	capacity: CapacityVars;
};

function isObject(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function assertNumber(path: string, v: unknown): asserts v is number {
	if (typeof v !== 'number' || Number.isNaN(v)) {
		throw new Error(`${path} must be number`);
	}
}

function assertNonNegative(path: string, v: number) {
	if (v < 0) throw new Error(`${path} must be >= 0`);
}

function assertPositive(path: string, v: number) {
	if (v <= 0) throw new Error(`${path} must be > 0`);
}

function validateResource(input: unknown): ResourceVars {
	if (!isObject(input)) throw new Error('resource must be an object');

	const r = input as ResourceVars;

	assertNumber('resource.baseOre', r.baseOre);
	assertNumber('resource.baseGold', r.baseGold);
	assertNumber('resource.baseWood', r.baseWood);
	assertNonNegative('resource.baseOre', r.baseOre);
	assertNonNegative('resource.baseGold', r.baseGold);
	assertNonNegative('resource.baseWood', r.baseWood);

	assertNumber('resource.baseOreProductionPerHour', r.baseOreProductionPerHour);
	assertNumber(
		'resource.baseGoldProductionPerHour',
		r.baseGoldProductionPerHour
	);
	assertNumber(
		'resource.baseWoodProductionPerHour',
		r.baseWoodProductionPerHour
	);
	assertNonNegative(
		'resource.baseOreProductionPerHour',
		r.baseOreProductionPerHour
	);
	assertNonNegative(
		'resource.baseGoldProductionPerHour',
		r.baseGoldProductionPerHour
	);
	assertNonNegative(
		'resource.baseWoodProductionPerHour',
		r.baseWoodProductionPerHour
	);

	assertNumber(
		'resource.baseOreMultiplierProductionPerHour',
		r.baseOreMultiplierProductionPerHour
	);
	assertNumber(
		'resource.baseGoldMultiplierProductionPerHour',
		r.baseGoldMultiplierProductionPerHour
	);
	assertNumber(
		'resource.baseWoodMultiplierProductionPerHour',
		r.baseWoodMultiplierProductionPerHour
	);
	assertPositive(
		'resource.baseOreMultiplierProductionPerHour',
		r.baseOreMultiplierProductionPerHour
	);
	assertPositive(
		'resource.baseGoldMultiplierProductionPerHour',
		r.baseGoldMultiplierProductionPerHour
	);
	assertPositive(
		'resource.baseWoodMultiplierProductionPerHour',
		r.baseWoodMultiplierProductionPerHour
	);

	// Население
	assertNumber('resource.basePeople', r.basePeople);
	assertNonNegative('resource.basePeople', r.basePeople);

	assertNumber(
		'resource.basePeopleProductionPerHour',
		r.basePeopleProductionPerHour
	);
	assertNonNegative(
		'resource.basePeopleProductionPerHour',
		r.basePeopleProductionPerHour
	);

	return r;
}

function validateCapacity(input: unknown): CapacityVars {
	if (!isObject(input)) throw new Error('capacity must be an object');

	const c = input as CapacityVars;

	assertNumber('capacity.capacityAll', c.capacityAll);
	assertNonNegative('capacity.capacityAll', c.capacityAll);

	assertNumber('capacity.capacityAllMultiplier', c.capacityAllMultiplier);
	assertPositive('capacity.capacityAllMultiplier', c.capacityAllMultiplier);

	assertNumber('capacity.capacityOre', c.capacityOre);
	assertNumber('capacity.capacityGold', c.capacityGold);
	assertNumber('capacity.capacityWood', c.capacityWood);
	assertNonNegative('capacity.capacityOre', c.capacityOre);
	assertNonNegative('capacity.capacityGold', c.capacityGold);
	assertNonNegative('capacity.capacityWood', c.capacityWood);

	return c;
}

export function validateVarsResource(input: unknown): VarsResource {
	if (!isObject(input)) {
		throw new Error('Balance is not an object');
	}

	const b = input as VarsResource;

	assertNumber('version', b.version);

	// Вложенные секции
	const resource = validateResource(b.resource);
	const capacity = validateCapacity(b.capacity);

	return {
		version: b.version,
		resource,
		capacity,
	};
}

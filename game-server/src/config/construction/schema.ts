export type Construction = {
	version: number;
	baseMaxParallelConstructions: number;
	constructionSpeedMultiplier: number;
};

export function validateConstruction(input: any): Construction {
	if (!input || typeof input !== 'object') {
		throw new Error('Balance is not an object');
	}

	const b = input as Construction;

	if (typeof b.version !== 'number')
		throw new Error('Construction.version must be number');

	if (typeof b.baseMaxParallelConstructions !== 'number')
		throw new Error('baseMaxParallelConstructions must be number');
	if (typeof b.constructionSpeedMultiplier !== 'number')
		throw new Error('constructionSpeedMultiplier must be number');

	return b;
}

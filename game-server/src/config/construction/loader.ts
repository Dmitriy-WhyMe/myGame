import fs from 'fs';
import path from 'path';
import { DEFAULT_CONSTRUCTION } from './defaults';
import { Construction, validateConstruction } from './schema';

function deepMerge<T extends Record<string, any>>(
	base: T,
	patch: Partial<T>
): T {
	const out: any = Array.isArray(base) ? [...base] : { ...base };

	for (const [k, v] of Object.entries(patch || {})) {
		if (
			v &&
			typeof v === 'object' &&
			!Array.isArray(v) &&
			base[k] &&
			typeof base[k] === 'object'
		) {
			out[k] = deepMerge(base[k], v as any);
		} else {
			out[k] = v;
		}
	}

	return out;
}

function readOverridesFile(): Partial<Construction> | null {
	try {
		const filePath = path.resolve(
			process.cwd(),
			'src/config/construction/construction.overrides.json'
		);
		if (!fs.existsSync(filePath)) return null;

		const raw = fs.readFileSync(filePath, 'utf-8');
		const parsed = JSON.parse(raw);
		return parsed;
	} catch {
		return null;
	}
}

let cachedConstruction: Construction | null = null;

export function loadConstruction(): Construction {
	const overrides = readOverridesFile();
	const merged = deepMerge(DEFAULT_CONSTRUCTION, overrides || {});
	const validated = validateConstruction(merged);
	cachedConstruction = validated;
	return validated;
}

export function getConstruction(): Construction {
	if (!cachedConstruction) return loadConstruction();
	return cachedConstruction;
}

import fs from 'fs';
import path from 'path';
import { DEFAULT_MISSIONS } from './defaults';
import { MissionsConfig, validateMissionsConfig } from './schema';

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

function readOverridesFile(): Partial<MissionsConfig> | null {
	try {
		const filePath = path.resolve(
			process.cwd(),
			'src/config/missions/missions.overrides.json'
		);
		if (!fs.existsSync(filePath)) return null;

		const raw = fs.readFileSync(filePath, 'utf-8');
		const parsed = JSON.parse(raw);
		return parsed;
	} catch {
		return null;
	}
}

let cachedMissionsConfig: MissionsConfig | null = null;

export function loadMissionsConfig(): MissionsConfig {
	const overrides = readOverridesFile();
	const merged = deepMerge(DEFAULT_MISSIONS, overrides || {});
	const validated = validateMissionsConfig(merged);
	cachedMissionsConfig = validated;
	return validated;
}

export function getMissionsConfig(): MissionsConfig {
	if (!cachedMissionsConfig) return loadMissionsConfig();
	return cachedMissionsConfig;
}

import fs from 'fs';
import path from 'path';
import { DEFAULT_RESEARCHERS } from './defaults';
import { ResearchersConfig, validateResearchersConfig } from './schema';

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

function readOverridesFile(): Partial<ResearchersConfig> | null {
	try {
		const filePath = path.resolve(
			process.cwd(),
			'src/config/researchers/researchers.overrides.json'
		);
		if (!fs.existsSync(filePath)) return null;

		const raw = fs.readFileSync(filePath, 'utf-8');
		const parsed = JSON.parse(raw);
		return parsed;
	} catch {
		return null;
	}
}

let cachedResearchersConfig: ResearchersConfig | null = null;

export function loadResearchersConfig(): ResearchersConfig {
	const overrides = readOverridesFile();
	const merged = deepMerge(DEFAULT_RESEARCHERS, overrides || {});
	const validated = validateResearchersConfig(merged);
	cachedResearchersConfig = validated;
	return validated;
}

export function getResearchersConfig(): ResearchersConfig {
	if (!cachedResearchersConfig) return loadResearchersConfig();
	return cachedResearchersConfig;
}

import fs from 'fs';
import path from 'path';
import { DEFAULT_RESOURCE } from './default';
import { VarsResource, validateVarsResource } from './shema';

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

function readOverridesFile(): Partial<VarsResource> | null {
	try {
		const filePath = path.resolve(
			process.cwd(),
			'src/config/resource/resource.overrides.json'
		);
		if (!fs.existsSync(filePath)) return null;

		const raw = fs.readFileSync(filePath, 'utf-8');
		const parsed = JSON.parse(raw);
		return parsed;
	} catch {
		return null;
	}
}

let cachedVarsResource: VarsResource | null = null;

export function loadVarsResource(): VarsResource {
	const overrides = readOverridesFile();
	const merged = deepMerge(DEFAULT_RESOURCE, overrides || {});
	const validated = validateVarsResource(merged);
	cachedVarsResource = validated;
	return validated;
}

export function getVarsResource(): VarsResource {
	if (!cachedVarsResource) return loadVarsResource();
	return cachedVarsResource;
}

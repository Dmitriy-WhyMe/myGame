import { ResourceType } from '../types/resources.types';
import type { StorageAllocation } from '../types/resources.types';

export const STORAGE_UNITS = 10000;
const keys = Object.values(ResourceType);

// Explicit shares have fixed precision; legacy saves keep the exact historical 1/3 split.
export function isStorageAllocation(value: unknown): value is StorageAllocation {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	const map = value as Record<string, unknown>;
	if (Object.keys(map).length !== keys.length) return false;
	let sum = 0;
	for (const key of keys) {
		const part = map[key];
		if (!Object.prototype.hasOwnProperty.call(map, key) || typeof part !== 'number'
			|| !Number.isSafeInteger(part) || part < 0 || part > STORAGE_UNITS) return false;
		sum += part;
	}
	return sum === STORAGE_UNITS;
}

export function warehouseLimits(total: number, shares: StorageAllocation | null): Record<ResourceType, number> {
	if (!shares) return { gold: total / 3, wood: total / 3, ore: total / 3 };
	// Largest remainder preserves every whole place; deterministic ties: gold, wood, ore.
	const whole = Math.floor(total);
	const parts = keys.map((key, index) => {
		const raw = whole * shares[key] / STORAGE_UNITS;
		return { key, index, slots: Math.floor(raw), rest: raw - Math.floor(raw) };
	}).sort((a,b) => b.rest - a.rest || a.index - b.index);
	const left = whole - parts.reduce((sum, p) => sum + p.slots, 0);
	for (let i = 0; i < left; i++) parts[i].slots++;
	// A science multiplier can leave a fraction of a place; keep the server total
	// unchanged without adding a whole public unit or granting room to a zero share.
	const fractionOwner = parts.find(p => shares[p.key] > 0)!;
	fractionOwner.slots += total - whole;
	return Object.fromEntries(parts.map(p => [p.key, p.slots])) as Record<ResourceType, number>;
}

/** Do not add a player's saved editing preference to pre-existing spy/public views. */
export function withoutStorageAllocation<T extends { storageAllocation?: StorageAllocation }>(possession: T): Omit<T, 'storageAllocation'> {
	const { storageAllocation: _privateShares, ...visible } = possession;
	return visible;
}

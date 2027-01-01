import fs from 'fs';
import path from 'path';
import type { MonsterMarker } from './MonsterServiceClient';

type Owner = { monsterDiscoveries?: Record<string, string> };
const signature = (m: MonsterMarker) => m.id + ':' + m.spawned_at;
export function isMonsterDiscovered(owner: Owner | undefined, marker: MonsterMarker): boolean {
	return owner?.monsterDiscoveries?.[marker.cell_key] === signature(marker);
}

const servicesDir = path.resolve(__dirname, '../../../services');
let cached: { file: string; version: string; byCell: Map<string, MonsterMarker> } | undefined;
// Rust is the world writer. A synchronous read lets discovery commit together
// with the mission outcome. A partial/corrupt snapshot throws; the tick can retry.
export function currentMonsterCells(requireSnapshot = false): ReadonlyMap<string, MonsterMarker> {
	if (process.env.MONSTER_SERVICE_ENABLED?.trim().toLowerCase() === 'false') return new Map();
	const file = path.resolve(servicesDir, process.env.MONSTER_STATE_FILE || 'saves/monsters.json');
	let stat: fs.BigIntStats;
	try { stat = fs.statSync(file, { bigint: true }); } catch (error) {
		// Rust itself treats a missing save as a new, empty world.
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
			cached = undefined;
			if (!requireSnapshot) return new Map();
		}
		throw error;
	}
	const version = [stat.ino, stat.mtimeNs, stat.ctimeNs, stat.size].join(':');
	if (cached?.file === file && cached.version === version) return cached.byCell;
	const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
	if (!Array.isArray(raw?.monsters)) throw new Error('Monster snapshot unavailable');
	const byCell = new Map<string, MonsterMarker>();
	for (const item of raw.monsters) {
		if (!item || !Number.isSafeInteger(item.id) || item.id < 1 ||
			!Number.isSafeInteger(item.spawned_at) || item.spawned_at < 0 ||
			typeof item.region_key !== 'string' || typeof item.cell_key !== 'string' ||
			!Number.isSafeInteger(item.level) || byCell.has(item.cell_key)) throw new Error('Invalid monster snapshot');
		const { id, region_key, cell_key, level, spawned_at } = item;
		byCell.set(cell_key, { id, region_key, cell_key, level, spawned_at });
	}
	cached = { file, version, byCell };
	return byCell;
}

// Call only after a successful explorer arrival, never on order or return.
export function recordMonsterDiscovery(owner: Owner, cellKey: string, arrivedAtMs: number): (MonsterMarker & { newlyDiscovered: boolean }) | undefined {
	const monster = currentMonsterCells(true).get(cellKey);
	if (monster && monster.spawned_at <= Math.floor(arrivedAtMs / 1000)) {
		// Compare and update synchronously against the very same authoritative
		// spawn identity, including when two explorers arrive in the same tick.
		const newlyDiscovered = !isMonsterDiscovered(owner, monster);
		(owner.monsterDiscoveries ??= {})[cellKey] = signature(monster);
		return { ...monster, newlyDiscovered };
	}
	// A delayed older arrival cannot unlearn a newer spawn discovered by
	// another already completed mission while this one waited for the map.
	if (owner.monsterDiscoveries && (!monster || !isMonsterDiscovered(owner, monster))) {
		delete owner.monsterDiscoveries[cellKey];
	}
	return undefined;
}

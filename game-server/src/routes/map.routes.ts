import type express from 'express';
import { inboxIdentity } from '../services/InboxSession';
import { isMonsterDiscovered } from '../services/MonsterDiscovery';
import fs from 'fs';
import path from 'path';

import {
	PlayerRace,
	TypePossession,
	Teraine,
	playerProfile,
} from '../types/playerProfile.types';
import {
	MonsterServiceClient,
	type MonsterMarker,
} from '../services/MonsterServiceClient';

/**
 * ====== Paths ======
 */
const MAP_FILE = path.resolve(__dirname, '..', 'data', 'map_70x20.json');
const USERS_FILE = path.resolve(__dirname, '..', 'data', 'users.json');
const PROFILES_FILE = path.resolve(__dirname, '..', 'data', 'profiles.json');

/**
 * ====== Map types ======
 */
interface MapMeta {
	bigWidth: number;
	bigHeight: number;
}

interface MapSubCell {
	innerIndex: number;
	terrain: string;
	cellsCount: number;
}

interface MapBigCell {
	key: string;
	x?: number;
	y?: number;
	subCells: MapSubCell[];
}

interface MapData {
	meta: MapMeta;
	map: MapBigCell[];
}

/**
 * ====== Settlement marker ======
 */
interface SettlementMarker {
	profileId: number;
	login: string;
	possessionId: number;
	title: string;
	race: PlayerRace;
	type: TypePossession;
	mainBuildingLvl: number;
	numberOfCells: number;
	terrain: Teraine;
	cellKey: string;
}

type PublicMapSubCell = Omit<MapSubCell, 'cellsCount'> & {
	cellsCount?: number;
	settlements: SettlementMarker[];
	monsters: MonsterMarker[];
};
type PublicMapBigCell = Omit<MapBigCell, 'subCells'> & {
	subCells: PublicMapSubCell[];
};
type PublicMapData = Omit<MapData, 'map'> & { map: PublicMapBigCell[] };

/**
 * ====== Safe loaders ======
 */
function loadJSONSafe<T>(filePath: string, fallback: T): T {
	try {
		if (!fs.existsSync(filePath)) return fallback;
		const raw = fs.readFileSync(filePath, 'utf-8');
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
}

function loadMap(): MapData | null {
	return loadJSONSafe<MapData | null>(MAP_FILE, null);
}

function loadUsers(): Array<{ id: number; login: string; race: PlayerRace }> {
	const data = loadJSONSafe<{ users?: unknown }>(USERS_FILE, {});
	if (!Array.isArray(data.users)) return [];

	return data.users.filter(
		(u): u is { id: number; login: string; race: PlayerRace } =>
			typeof u?.id === 'number' &&
			typeof u?.login === 'string' &&
			typeof u?.race === 'string'
	);
}

function loadProfiles(): playerProfile[] {
	const data = loadJSONSafe<{ profiles?: unknown }>(PROFILES_FILE, {});
	if (!Array.isArray(data.profiles)) return [];
	return data.profiles as playerProfile[];
}

/**
 * ====== Enrichment ======
 */
function buildUserIndex(
	users: Array<{ id: number; login: string; race: PlayerRace }>
): Map<number, { login: string; race: PlayerRace }> {
	const index = new Map<number, { login: string; race: PlayerRace }>();
	for (const u of users) {
		index.set(u.id, { login: u.login, race: u.race });
	}
	return index;
}

function enrichMapWithSettlements(
	mapData: MapData,
	profiles: playerProfile[],
	users: Array<{ id: number; login: string; race: PlayerRace }>,
	monsters: MonsterMarker[],
	viewerProfileId?: number
): PublicMapData {
	const userIndex = buildUserIndex(users);
	const viewer = profiles.find((profile) => profile.id === viewerProfileId);
	const exploredCells = new Set(viewer?.exploredCells ?? []);

	const settlementsByCellKey = new Map<string, SettlementMarker[]>();
	const monstersByCellKey = new Map<string, MonsterMarker[]>();
	for (const monster of monsters) {
		const list = monstersByCellKey.get(monster.cell_key);
		if (list) list.push(monster);
		else monstersByCellKey.set(monster.cell_key, [monster]);
	}

	for (const profile of profiles) {
		const userInfo = userIndex.get(profile.id);

		const login = userInfo?.login ?? `user_${profile.id}`;
		const race = profile.race ?? userInfo?.race ?? PlayerRace.Knights;

		for (const possession of profile.possessions ?? []) {
			if (!possession.cellKey) continue;

			const marker: SettlementMarker = {
				profileId: profile.id,
				login,
				possessionId: possession.id,
				title: possession.title,
				race,
				type: possession.type,
				mainBuildingLvl: possession.mainBuildingLvl,
				numberOfCells: possession.numberOfCells,
				terrain: possession.teraine,
				cellKey: possession.cellKey,
			};

			const list = settlementsByCellKey.get(possession.cellKey);
			if (list) list.push(marker);
			else settlementsByCellKey.set(possession.cellKey, [marker]);
		}
	}

	return {
		meta: mapData.meta,
		map: mapData.map.map((bigCell) => ({
			...bigCell,
			subCells: bigCell.subCells.map((subCell) => {
				const fullCellKey = `${bigCell.key}-${subCell.innerIndex}`;
				const settlements = settlementsByCellKey.get(fullCellKey) ?? [];
				const cellMonsters = monstersByCellKey.get(fullCellKey) ?? [];
				const canSeeCellsCount =
					exploredCells.has(fullCellKey) ||
					settlements.some((settlement) => settlement.profileId === viewerProfileId);

				return {
					innerIndex: subCell.innerIndex,
					terrain: subCell.terrain,
					...(canSeeCellsCount ? { cellsCount: subCell.cellsCount } : {}),
					settlements,
					monsters: cellMonsters,
				};
			}),
		})),
	};
}

/**
 * ====== Route registration ======
 */
export function registerMapRoutes(app: express.Application) {
	const monsterService = new MonsterServiceClient();

	app.get('/api/internal/monster-regions', (_req, res) => {
		const mapData = loadMap();
		if (!mapData) {
			return res.status(503).json({ success: false, error: 'Карта недоступна' });
		}

		const occupiedCellKeys = new Set(
			loadProfiles().flatMap((profile) =>
				(profile.possessions ?? [])
					.map((possession) => possession.cellKey)
					.filter((cellKey): cellKey is string => Boolean(cellKey))
			)
		);

		return res.json({
			regions: mapData.map.map((region) => ({
				key: region.key,
				cell_keys: region.subCells.map(
					(subCell) => `${region.key}-${subCell.innerIndex}`
				),
				occupied_cell_keys: region.subCells
					.map((subCell) => `${region.key}-${subCell.innerIndex}`)
					.filter((cellKey) => occupiedCellKeys.has(cellKey)),
			})),
		});
	});

	// Research dates are private. The legacy map viewer query is not authentication;
	// use the existing verified HttpOnly session under its /api/inbox cookie path.
	app.get('/api/inbox/map-exploration', (req, res) => {
		res.set('Cache-Control', 'no-store');
		try {
			const session = inboxIdentity(req);
			if (!session) return res.sendStatus(401);
			const viewer = loadProfiles().find(profile =>
				profile.id === session.profileId && profile.inboxId === session.inboxId);
			if (!viewer) return res.sendStatus(401);
			const mapData = loadMap();
			if (!mapData) return res.sendStatus(503);

			const researched = new Set(Array.isArray(viewer.exploredCells) ? viewer.exploredCells : []);
			const exploredCells: string[] = [];
			const exploredAtByCell: Record<string, number> = {};
			const now = Date.now();
			// Filter against the actual map; omit malformed/stale persisted keys and
			// do not invent dates for legacy explored cells.
			for (const region of mapData.map) {
				for (const cell of region.subCells) {
					const key = `${region.key}-${cell.innerIndex}`;
					if (!researched.has(key)) continue;
					exploredCells.push(key);
					const timestamp = viewer.exploredAtByCell?.[key];
					if (typeof timestamp === 'number' && Number.isSafeInteger(timestamp) &&
						timestamp > 0 && timestamp <= now) exploredAtByCell[key] = timestamp;
				}
			}
			return res.json({ profileId: viewer.id, exploredCells, exploredAtByCell });
		} catch {
			return res.sendStatus(503);
		}
	});

	app.get(['/api/map', '/api/inbox/map'], async (req, res) => {
		res.set('Cache-Control', 'no-store');
		const profiles = loadProfiles();
		let viewer: playerProfile | undefined;
		if (req.path === '/api/inbox/map') {
			try {
				const session = inboxIdentity(req);
				viewer = session && profiles.find(p => p.id === session.profileId && p.inboxId === session.inboxId);
				if (!viewer || Number(req.query.profileId ?? viewer.id) !== viewer.id) return res.sendStatus(401);
			} catch { return res.sendStatus(503); }
		}
		const mapData = loadMap();

		if (!mapData) {
			return res.status(404).json({
				success: false,
				error: 'Карта не найдена или повреждена',
				timestamp: new Date().toISOString(),
			});
		}

		let visible: MonsterMarker[] = [];
		if (viewer && Object.keys(viewer.monsterDiscoveries ?? {}).length) {
			const result = await monsterService.getMonsters();
			if (result.ok) visible = result.data.filter(marker => isMonsterDiscovered(viewer, marker));
		}
		const enriched = enrichMapWithSettlements(mapData, profiles, loadUsers(), visible, viewer?.id);
		return res.json(enriched);
	});
}

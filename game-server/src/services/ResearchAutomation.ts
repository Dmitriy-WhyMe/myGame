import { randomUUID } from 'crypto';
import type { PlayerGameContext } from './ProfileService';
import type { PlayerBuilding } from '../types/buildings.types';
import type { Possession } from '../types/playerProfile.types';
import type { playerMission } from '../types/missions.types';
import type { ResearchAutoConfig, ResearchOrigin, ResearchSpeed } from '../types/research.types';
import { getMaxPlayerMissions } from '../domain/missions';

export const RESEARCH_SECTOR_CELLS = 63;
const RESEARCH_BUILDING_TEMPLATE = 7;
const SPEEDS = new Set<ResearchSpeed>(['slow','normal','fast','veryFast']);
export const isResearchSpeed = (value: unknown): value is ResearchSpeed => SPEEDS.has(value as ResearchSpeed);
export const sameResearchOrigin = (a: ResearchOrigin | undefined, b: ResearchOrigin) =>
	a?.possessionId === b.possessionId && a.buildingId === b.buildingId;
type ResearchBuilding = { possession: Possession; building: PlayerBuilding; origin: ResearchOrigin };
type Sector = { key: string; subCells: { innerIndex: number; terrain: string; key?: string }[] };
export type ResearchMap = { meta?: {bigWidth?:number;bigHeight?:number}; map: Sector[] };
const isInt = (value: unknown, min: number, max: number): value is number =>
	typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;

export function getResearchBuildings(ctx: PlayerGameContext): ResearchBuilding[] {
	const result: ResearchBuilding[] = [];
	for (const possession of ctx.profile.possessions ?? []) {
		const managed = possession.id === ctx.managedPossessionId && possession.cellKey === ctx.managedPossessionCellKey;
		const buildings = managed
			? ctx.buildingManager.getPlayerBuildings().map(pb => ctx.buildingManager.getPlayerBuilding(pb.id) ?? pb)
			: (possession.buildings as unknown as PlayerBuilding[]);
		for (const building of (Array.isArray(buildings) ? buildings : [])) {
			if (building?.buildingId !== RESEARCH_BUILDING_TEMPLATE || typeof building.id !== 'string' || !building.researchers) continue;
			result.push({ possession, building, origin: { possessionId: possession.id, buildingId: building.id } });
		}
	}
	return result;
}

const activeResearch = (ctx: PlayerGameContext) => ctx.profile.missions.filter(m => m.target === 'CellResearch');
const availableAt = (item: ResearchBuilding) => {
	const alive = item.building.researchers?.aliveResearchers;
	return !item.building.isConstructing && !item.building.isQueued && isInt(alive,0,Number.MAX_SAFE_INTEGER) ? alive : 0;
};

/** Legacy missions had no building identity: reserve their slots deterministically in the origin city. */
export function freeResearchersByBuilding(ctx: PlayerGameContext, buildings = getResearchBuildings(ctx)): Map<ResearchBuilding, number> {
	const missions = activeResearch(ctx);
	const free = new Map<ResearchBuilding, number>();
	const legacyByCell = new Map<string, number>();
	for (const mission of missions) {
		if (!mission.researchOrigin) {
			const key = mission.exitLocation.cellKeyPossession;
			legacyByCell.set(key, (legacyByCell.get(key) ?? 0) + 1);
		}
	}
	for (const item of buildings) {
		const tagged = missions.filter(m => sameResearchOrigin(m.researchOrigin, item.origin)).length;
		const unassigned = legacyByCell.get(item.possession.cellKey) ?? 0;
		const capacity = Math.max(0, availableAt(item) - tagged);
		const legacy = Math.min(capacity, unassigned);
		legacyByCell.set(item.possession.cellKey, unassigned - legacy);
		free.set(item, capacity - legacy);
	}
	return free;
}

/** Casualty belongs to the researcher's actual source, not a newly activated city. */
export function killResearcherAtOrigin(ctx: PlayerGameContext, mission: playerMission): void {
	const candidates = getResearchBuildings(ctx).filter(item =>
		item.possession.cellKey === mission.exitLocation.cellKeyPossession &&
		(!mission.researchOrigin || sameResearchOrigin(mission.researchOrigin, item.origin)));
	const selected = candidates.find(item => {
		const alive = item.building.researchers?.aliveResearchers ?? 0;
		const tagged = mission.researchOrigin ? 0 : activeResearch(ctx).filter(m => sameResearchOrigin(m.researchOrigin,item.origin)).length;
		return alive > tagged;
	});
	if (selected?.building.researchers) selected.building.researchers.aliveResearchers -= 1;
}

const configured = (ctx: PlayerGameContext): ResearchAutoConfig[] => {
	if (!Array.isArray(ctx.profile.autoResearch)) ctx.profile.autoResearch = [];
	const configs = ctx.profile.autoResearch.filter(cfg => cfg && typeof cfg.buildingId === 'string' &&
		isInt(cfg.possessionId,1,Number.MAX_SAFE_INTEGER) && isInt(cfg.sectorX,1,10000) &&
		isInt(cfg.sectorY,1,10000) && isResearchSpeed(cfg.speedMode) && typeof cfg.active === 'boolean' &&
		typeof cfg.repeat === 'boolean' && isInt(cfg.reservedMissionSlots,0,Number.MAX_SAFE_INTEGER) &&
		isInt(cfg.nextCell,1,RESEARCH_SECTOR_CELLS+1) && isInt(cfg.completed,0,RESEARCH_SECTOR_CELLS) &&
		typeof cfg.passId === 'string');
	if (configs.length !== ctx.profile.autoResearch.length) ctx.profile.autoResearch = configs;
	return ctx.profile.autoResearch;
};
function defaultConfig(item: ResearchBuilding, max: number): ResearchAutoConfig {
	const [x,y] = item.possession.cellKey.split('-').map(Number);
	return {
		...item.origin, sectorX: isInt(x,1,10000) ? x : 1, sectorY: isInt(y,1,10000) ? y : 1,
		speedMode:'fast', active:false, repeat:false, reservedMissionSlots:Math.min(2,max),
		nextCell:1, completed:0, passId:'',
	};
}
const maxSlots = (ctx: PlayerGameContext) => getMaxPlayerMissions(ctx.scienceManager.getCompletedScienceLevels());
const mapLimits = (map: ResearchMap | null) => ({
	mapWidth: map?.meta?.bigWidth ?? 70,
	mapHeight: map?.meta?.bigHeight ?? 20,
	sectorCellCount: RESEARCH_SECTOR_CELLS,
});
export function researchAutoState(ctx: PlayerGameContext, map: ResearchMap | null) {
	const max = maxSlots(ctx);
	const settings = getResearchBuildings(ctx).map(item => {
		const entry = configured(ctx).find(cfg => sameResearchOrigin(cfg,item.origin)) ?? defaultConfig(item,max);
		const inFlight = activeResearch(ctx).filter(m => sameResearchOrigin(m.researchOrigin,item.origin)).length;
		const { passId: _pass, retryAt: _retry, lastDispatchedAt: _last, ...publicEntry } = entry;
		const status = entry.active ? (inFlight > 0 ? 'running' : 'waiting')
			: entry.nextCell > RESEARCH_SECTOR_CELLS && inFlight === 0 ? 'completed' : 'idle';
		return { ...publicEntry, reservedMissionSlots:Math.min(entry.reservedMissionSlots,max), status };
	});
	return { profileId:ctx.profile.id, settings, maxMissionSlots:max, ...mapLimits(map) };
}

export function changeResearchAuto(ctx: PlayerGameContext, map: ResearchMap | null, raw: unknown): string | undefined {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 'Некорректные параметры исследования';
	const req = raw as Record<string, unknown>;
	if (!isInt(req.possessionId,1,Number.MAX_SAFE_INTEGER) || typeof req.buildingId !== 'string') return 'Некорректное здание';
	const origin = { possessionId:req.possessionId, buildingId:req.buildingId };
	const buildings = getResearchBuildings(ctx);
	const item = buildings.find(b => sameResearchOrigin(b.origin,origin));
	if (!item) return 'Исследовательский корпус не найден';
	const max = maxSlots(ctx);
	if (req.action !== 'start' && req.action !== 'stop' && req.action !== 'settings') return 'Некорректное действие';
	if (req.repeat !== undefined && typeof req.repeat !== 'boolean') return 'Некорректная настройка повтора';
	if (req.reservedMissionSlots !== undefined && !isInt(req.reservedMissionSlots,0,max)) return 'Некорректный резерв миссий';
	if (req.applyToAll !== undefined && typeof req.applyToAll !== 'boolean') return 'Некорректная настройка';
	if (req.action === 'start') {
		if (item.building.isConstructing || item.building.isQueued) return 'Корпус ещё строится';
		const { mapWidth,mapHeight } = mapLimits(map);
		if (!isInt(req.sectorX,1,mapWidth) || !isInt(req.sectorY,1,mapHeight) ||
			!map?.map.some(s => s.key === `${req.sectorX}-${req.sectorY}`) || !isResearchSpeed(req.speedMode)) return 'Некорректный сектор или скорость';
	}
	const configs = configured(ctx);
	const targets = req.action === 'settings' && req.applyToAll === true ? buildings : [item];
	for (const target of targets) {
		let cfg = configs.find(value => sameResearchOrigin(value,target.origin));
		if (!cfg) { cfg = defaultConfig(target,max); configs.push(cfg); }
		if (req.action !== 'stop') {
			if (typeof req.repeat === 'boolean') cfg.repeat = req.repeat;
			if (typeof req.reservedMissionSlots === 'number') cfg.reservedMissionSlots = req.reservedMissionSlots;
		}
		if (req.action === 'start') {
			const reset = cfg.sectorX !== req.sectorX || cfg.sectorY !== req.sectorY ||
				!cfg.passId || (!cfg.active && cfg.nextCell > RESEARCH_SECTOR_CELLS &&
					!activeResearch(ctx).some(m => sameResearchOrigin(m.researchOrigin,cfg) && m.researchAutoPassId === cfg.passId));
			if (reset) {
				cfg.nextCell=1; cfg.completed=0; cfg.passId=randomUUID(); cfg.retryAt=undefined;
			}
			cfg.sectorX=req.sectorX as number; cfg.sectorY=req.sectorY as number;
			cfg.speedMode=req.speedMode as ResearchSpeed; cfg.active=true;
		} else if (req.action === 'stop') {
			cfg.active=false;
		}
	}
	return undefined;
}

/** Each resolved attempt increments progress once; obsolete passes cannot change a newly configured traversal. */
export function markResearchAttemptCompleted(ctx: PlayerGameContext, mission: playerMission) {
	if (!mission.researchOrigin || !mission.researchAutoPassId) return;
	const cfg = configured(ctx).find(item => sameResearchOrigin(mission.researchOrigin,item) && item.passId === mission.researchAutoPassId);
	if (cfg) cfg.completed = Math.min(RESEARCH_SECTOR_CELLS,cfg.completed+1);
}

export function scheduleResearch(ctx: PlayerGameContext, map: ResearchMap, occupiedCells: ReadonlySet<string>,
	knownMonsterAt: (key:string) => boolean,
	dispatch: (item: ResearchBuilding, cell: Sector['subCells'][number], key: string, cfg: ResearchAutoConfig) => boolean): boolean {
	const configs = configured(ctx);
	const buildings = getResearchBuildings(ctx);
	const free = freeResearchersByBuilding(ctx,buildings);
	const occupiedByMission = new Set(ctx.profile.missions.map(m => m.placeArrival.cellKeyPossession));
	const max = maxSlots(ctx);
	const now = Date.now();
	let changed = false;
	// Older dispatchers go first when mission slots reopen; repeating jobs cannot monopolize them.
	for (const cfg of [...configs].sort((a,b) => (a.lastDispatchedAt ?? 0)-(b.lastDispatchedAt ?? 0))) {
		if (!cfg.active) continue;
		const item = buildings.find(b => sameResearchOrigin(b.origin,cfg));
		if (!item) { cfg.active=false; changed=true; continue; }
		const currentPassInFlight = activeResearch(ctx).some(m =>
			sameResearchOrigin(m.researchOrigin,cfg) && m.researchAutoPassId === cfg.passId);
		if (cfg.nextCell > RESEARCH_SECTOR_CELLS) {
			if (currentPassInFlight) continue;
			if (!cfg.repeat) { cfg.active=false; changed=true; continue; }
			if (cfg.retryAt && cfg.retryAt > now) continue;
			cfg.nextCell=1; cfg.completed=0; cfg.passId=randomUUID(); cfg.retryAt=undefined; changed=true;
		}
		const sector = map.map.find(s => s.key === `${cfg.sectorX}-${cfg.sectorY}`);
		if (!sector) continue; // Map may be temporarily unavailable; never consume progress.
		const cells = new Map(sector.subCells.map(cell => [cell.innerIndex,cell]));
		let available = free.get(item) ?? 0;
		let dispatched = 0;
		while (cfg.nextCell <= RESEARCH_SECTOR_CELLS) {
			const cell = cells.get(cfg.nextCell);
			const key = `${sector.key}-${cfg.nextCell}`;
			// Sparse maps may omit coordinates; only actual cells count as processed.
			if (!cell) { cfg.nextCell++; changed=true; continue; }
			// Occupied settlements and destinations already assigned to another
			// mission cannot be dispatched under existing rules. Skip deterministically
			// for this pass; later repeats may reconsider them. Skip only the exact
			// still-existing monster instance already known to this profile.
			if (occupiedCells.has(key) || occupiedByMission.has(key) || knownMonsterAt(key)) {
				cfg.nextCell++; cfg.completed=Math.min(RESEARCH_SECTOR_CELLS,cfg.completed+1); changed=true; continue;
			}
			if (available <= 0 ||
				ctx.profile.missions.length >= Math.max(0,max-cfg.reservedMissionSlots)) break;
			if (!dispatch(item,cell,key,cfg)) break;
			occupiedByMission.add(key); available--; dispatched++; cfg.lastDispatchedAt=now;
			cfg.nextCell++; changed=true;
		}
		if (cfg.nextCell > RESEARCH_SECTOR_CELLS && !currentPassInFlight && dispatched === 0) {
			if (!cfg.repeat) cfg.active=false;
			else cfg.retryAt=now+30000; // An entirely occupied/missing sector must not busy-loop.
			changed=true;
		}
	}
	return changed;
}

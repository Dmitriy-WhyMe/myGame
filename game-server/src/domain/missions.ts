import { getMissionsConfig } from '../config/missions/loader';
import { playerMission } from '../types/missions.types';
import { playerProfile } from '../types/playerProfile.types';

export function getMaxPlayerMissions(): number {
	return getMissionsConfig().maxPlayerMissions;
}

export function getTargetMissionMultiplier(target: string): number {
	const { targetMultipliers } = getMissionsConfig();
	return targetMultipliers[target] ?? 1;
}

function isObject(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function toNonNegativeInt(v: unknown): number | null {
	if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
		return Math.floor(v);
	}

	if (typeof v === 'string' && v.trim().length > 0) {
		const parsed = Number(v);
		if (Number.isFinite(parsed) && parsed >= 0) return Math.floor(parsed);
	}

	return null;
}

function toPositiveNumber(v: unknown): number | null {
	if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
	if (typeof v === 'string' && v.trim().length > 0) {
		const parsed = Number(v);
		if (Number.isFinite(parsed) && parsed > 0) return parsed;
	}
	return null;
}

function isValidMissionTarget(v: unknown): v is playerMission['target'] {
	return typeof v === 'string' && v.length > 0;
}

function isValidMission(v: unknown): v is playerMission {
	if (!isObject(v)) return false;
	if (!isValidMissionTarget(v.target)) return false;

	if (toNonNegativeInt(v.timeRemaining) === null) return false;
	if (toNonNegativeInt(v.getThereTime) === null) return false;
	if (toNonNegativeInt(v.returnTime) === null) return false;

	const locationFields = ['idProfile', 'titlePossession', 'typePossession', 'cellKeyPossession'] as const;

	if (!isObject(v.exitLocation) || !isObject(v.placeArrival)) return false;

	for (const field of locationFields) {
		if (typeof v.exitLocation[field] !== 'string') return false;
		if (typeof v.placeArrival[field] !== 'string') return false;
	}

	return true;
}

function normalizeMissionTiming(mission: playerMission): playerMission {
	const rawBaseGetThere =
		toNonNegativeInt((mission as any).baseGetThereTimeSec) ??
		toNonNegativeInt(mission.getThereTime) ??
		0;
	const rawBaseReturn =
		toNonNegativeInt((mission as any).baseReturnTimeSec) ??
		toNonNegativeInt(mission.returnTime) ??
		0;

	const oldGetThere = toNonNegativeInt(mission.getThereTime) ?? 0;
	const oldReturn = toNonNegativeInt(mission.returnTime) ?? 0;
	const oldTotal = oldGetThere + oldReturn;
	const oldRemaining = toNonNegativeInt(mission.timeRemaining) ?? oldTotal;

	const configMultiplier = getTargetMissionMultiplier(mission.target);
	const ownMultiplier =
		toPositiveNumber((mission as any).timeMultiplier) ?? configMultiplier;
	const timeMultiplier = configMultiplier > 0 ? configMultiplier : ownMultiplier;

	const effectiveGetThere = Math.max(
		0,
		Math.round(rawBaseGetThere * timeMultiplier)
	);
	const effectiveReturn = Math.max(0, Math.round(rawBaseReturn * timeMultiplier));
	const effectiveTotal = effectiveGetThere + effectiveReturn;

	const progressRatio =
		oldTotal > 0 ? Math.max(0, Math.min(1, oldRemaining / oldTotal)) : 1;
	const effectiveRemaining = Math.max(
		0,
		Math.min(effectiveTotal, Math.round(effectiveTotal * progressRatio))
	);

	return {
		...mission,
		timeMultiplier,
		baseGetThereTimeSec: rawBaseGetThere,
		baseReturnTimeSec: rawBaseReturn,
		speedMode:
			typeof (mission as any).speedMode === 'string'
				? (mission as any).speedMode
				: undefined,
		deathChance:
			typeof (mission as any).deathChance === 'number'
				? (mission as any).deathChance
				: undefined,
		arrivalResolved:
			typeof (mission as any).arrivalResolved === 'boolean'
				? (mission as any).arrivalResolved
				: undefined,
		startedAt: toNonNegativeInt((mission as any).startedAt) ?? (mission as any).startedAt,
		arrivalAt: toNonNegativeInt((mission as any).arrivalAt) ?? (mission as any).arrivalAt,
		returnAt: toNonNegativeInt((mission as any).returnAt) ?? (mission as any).returnAt,
		getThereTime: String(effectiveGetThere),
		returnTime: String(effectiveReturn),
		timeRemaining: String(effectiveRemaining),
	};
}

export function normalizeProfileMissions(profile: playerProfile): boolean {
	const max = getMaxPlayerMissions();
	const source = profile.missions;

	if (!Array.isArray(source)) {
		profile.missions = [];
		return true;
	}

	const normalized = source
		.filter(isValidMission)
		.map(normalizeMissionTiming)
		.slice(0, max);

	if (
		normalized.length !== source.length ||
		normalized.some(
			(mission, index) => JSON.stringify(mission) !== JSON.stringify(source[index])
		)
	) {
		profile.missions = normalized;
		return true;
	}

	return false;
}

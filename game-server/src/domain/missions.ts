import { getMissionsConfig } from '../config/missions/loader';
import { getSpecialMissionAdditionalSlots } from '../config/science';
import { playerMission } from '../types/missions.types';
import { playerProfile } from '../types/playerProfile.types';

export function getMaxPlayerMissions(
	completedScienceLevels: Record<string, number> = {}
): number {
	return (
		getMissionsConfig().maxPlayerMissions +
		getSpecialMissionAdditionalSlots(completedScienceLevels)
	);
}

export function getTargetMissionMultiplier(target: string): number {
	const { targetMultipliers } = getMissionsConfig();
	return targetMultipliers[target] ?? 1;
}

const MISSION_SPEED_MULTIPLIERS: Record<string, number> = {
	slow: 0.25, normal: 0.5, fast: 0.75, veryFast: 1,
};

export function getMissionSpeedMultiplier(speedMode?: string): number {
	return MISSION_SPEED_MULTIPLIERS[speedMode ?? 'fast'] ?? MISSION_SPEED_MULTIPLIERS.fast;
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
	let oldRemaining = toNonNegativeInt(mission.timeRemaining) ?? oldTotal;
	const now = Date.now();
	if (mission.target === 'Battle' && Number.isFinite(mission.returnAt)) {
		oldRemaining = Math.min(oldRemaining, Math.max(0, Math.ceil(((mission.returnAt as number) - now) / 1000)));
	}

	const configMultiplier = getTargetMissionMultiplier(mission.target);
	const ownMultiplier =
		toPositiveNumber((mission as any).timeMultiplier) ?? configMultiplier;
	const timeMultiplier = configMultiplier > 0 ? configMultiplier : ownMultiplier;
	const speedMultiplier = mission.target === 'CellResearch' || mission.target === 'Battle'
		? getMissionSpeedMultiplier(mission.speedMode) : 1;

	const effectiveGetThere = Math.max(
		0,
		Math.round((rawBaseGetThere / speedMultiplier) * timeMultiplier)
	);
	const effectiveReturn = Math.max(0, Math.round((rawBaseReturn / speedMultiplier) * timeMultiplier));
	const effectiveTotal = effectiveGetThere + effectiveReturn;

	const progressRatio =
		oldTotal > 0 ? Math.max(0, Math.min(1, oldRemaining / oldTotal)) : 1;
	const effectiveRemaining = Math.max(
		0,
		Math.min(effectiveTotal, Math.round(effectiveTotal * progressRatio))
	);
	const battleTimingChanged = mission.target === 'Battle' &&
		(oldGetThere !== effectiveGetThere || oldReturn !== effectiveReturn);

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
		arrivalAt: battleTimingChanged
			? now + Math.max(0, effectiveRemaining - effectiveReturn) * 1000
			: toNonNegativeInt((mission as any).arrivalAt) ?? (mission as any).arrivalAt,
		returnAt: battleTimingChanged
			? now + effectiveRemaining * 1000
			: toNonNegativeInt((mission as any).returnAt) ?? (mission as any).returnAt,
		getThereTime: String(effectiveGetThere),
		returnTime: String(effectiveReturn),
		timeRemaining: String(effectiveRemaining),
	};
}

export function normalizeProfileMissions(profile: playerProfile): boolean {
	const source = profile.missions;

	if (!Array.isArray(source)) {
		profile.missions = [];
		return true;
	}

	const normalized = source
		.filter(isValidMission)
		.map(normalizeMissionTiming);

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

import type { ResourceType } from './resources.types';
import type { ResearchOrigin } from './research.types';

export const KNOWN_MISSION_TARGETS = [
	'CellResearch',
	'TransportationResources',
	'Battle',
] as const;

export type KnownMissionTarget = (typeof KNOWN_MISSION_TARGETS)[number];

// string оставлен для будущего расширения новых target без ломки типов
export type MissionTarget = KnownMissionTarget | (string & {});

export interface MissionLocation {
	idProfile: string;
	titlePossession: string;
	typePossession: string;
	cellKeyPossession: string;
}

export interface BattleMissionReport {
	success: boolean;
	error?: string;
	winner?: string;
	loot?: Record<string, number>;
	monsterDefeated?: boolean;
}

export interface playerMission {
	target: MissionTarget;
	timeMultiplier: number;
	baseGetThereTimeSec: number;
	baseReturnTimeSec: number;
	speedMode?: string;
	deathChance?: number;
	researchId?: string;
	researchOrigin?: ResearchOrigin;
	researchAutoPassId?: string;
	researchOutcome?: 'success' | 'death';
	researchOutcomeAt?: number;
	researchRetryAt?: number;
	arrivalResolved?: boolean;
	battleTarget?: { profileId?: number; possessionId?: number; monsterId?: number };
	battleUnits?: Record<string, number>;
	battleOrigins?: Record<string, number>;
	battleOriginPossessionId?: number;
	/** Only new resolved missions have this field. Old reports were already credited. */
	pendingBattleLoot?: Partial<Record<ResourceType, number>>;
	battleReport?: BattleMissionReport;
	returningUnits?: Record<string, number>;
	startedAt?: number;
	arrivalAt?: number;
	returnAt?: number;
	timeRemaining: string;
	getThereTime: string;
	returnTime: string;
	exitLocation: MissionLocation;
	placeArrival: MissionLocation;
}

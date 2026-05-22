export const KNOWN_MISSION_TARGETS = [
	'CellResearch',
	'TransportationResources',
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

export interface playerMission {
	target: MissionTarget;
	timeMultiplier: number;
	baseGetThereTimeSec: number;
	baseReturnTimeSec: number;
	speedMode?: string;
	deathChance?: number;
	arrivalResolved?: boolean;
	startedAt?: number;
	arrivalAt?: number;
	returnAt?: number;
	timeRemaining: string;
	getThereTime: string;
	returnTime: string;
	exitLocation: MissionLocation;
	placeArrival: MissionLocation;
}

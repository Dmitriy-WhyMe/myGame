export type ResearchSpeed = 'slow' | 'normal' | 'fast' | 'veryFast';
export type ResearchOrigin = { possessionId: number; buildingId: string };
export type ResearchAutoConfig = ResearchOrigin & {
	sectorX: number;
	sectorY: number;
	speedMode: ResearchSpeed;
	active: boolean;
	repeat: boolean;
	reservedMissionSlots: number;
	nextCell: number;
	completed: number;
	/** Identifies one traversal; late missions from previous passes cannot change progress. */
	passId: string;
	retryAt?: number;
	lastDispatchedAt?: number;
};

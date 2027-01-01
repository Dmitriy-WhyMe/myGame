import { createHash } from 'crypto';
import type { playerProfile } from '../types/playerProfile.types';
import type { playerMission } from '../types/missions.types';
import type { PlayerBuilding } from '../types/buildings.types';

export const RESEARCH_WAIT_MS = 30000;
const positiveTime = (value:unknown):value is number => typeof value==='number' && Number.isFinite(value) && value>0 && value<=Number.MAX_SAFE_INTEGER;
const seconds=(value:unknown)=> Math.max(0,Number.isFinite(Number(value))?Number(value):0);
export const hasActiveResearchAuto=(profile:playerProfile)=> Array.isArray(profile.autoResearch) && profile.autoResearch.some(cfg=>cfg?.active===true);
export const needsResearchJob=(profile:playerProfile)=> hasActiveResearchAuto(profile) || (Array.isArray(profile.missions) && profile.missions.some(m=>m.target==='CellResearch'));

/** Legacy missions counted down only during previous game ticks. Preserve remaining time at first scheduled migration. */
export function migrateResearchClock(mission:playerMission,now:number):boolean {
	if (mission.target!=='CellResearch') return false;
	if (mission.researchId && positiveTime(mission.arrivalAt) && positiveTime(mission.returnAt)) return false;
	const remaining=seconds(mission.timeRemaining);
	const back=seconds(mission.returnTime);
	if (!mission.researchId) {
		const hash=createHash('sha256').update(JSON.stringify([mission.exitLocation,mission.placeArrival,mission.startedAt,mission.arrivalAt,mission.getThereTime])).digest('hex');
		mission.researchId=[hash.slice(0,8),hash.slice(8,12),hash.slice(12,16),hash.slice(16,20),hash.slice(20,32)].join('-');
	}
	mission.arrivalAt=Math.ceil(now+Math.max(0,remaining-back)*1000);
	mission.returnAt=Math.ceil(now+remaining*1000);
	return true;
}

export function projectResearchMission(mission:playerMission, now=Date.now()):playerMission {
	if (mission.target!=='CellResearch'||!mission.researchId||!positiveTime(mission.returnAt)) return mission;
	const remaining=Math.max(0,Math.ceil((mission.returnAt-now)/1000));
	// Keep an unfinished arrival visible while the scheduler or discovery data is unavailable.
	const display=mission.arrivalResolved?Math.max(1,remaining):Math.max(1,remaining,seconds(mission.returnTime));
	return {...mission,timeRemaining:String(display)};
}

export function nextResearchDueAt(profile:playerProfile,urgent=false,now=Date.now()):number|null {
	if (!needsResearchJob(profile)) return null;
	const auto=hasActiveResearchAuto(profile);
	if (auto && urgent) return now;
	const due:number[]=[];
	for (const mission of profile.missions ?? []) {
		if (mission.target==='CellResearch') {
			if (!mission.researchId||!positiveTime(mission.arrivalAt)||!positiveTime(mission.returnAt)) {due.push(now);continue;}
			due.push(mission.arrivalResolved?mission.returnAt:Math.max(mission.arrivalAt,positiveTime(mission.researchRetryAt)?mission.researchRetryAt:0));
		} else if (auto && mission.target==='Battle') {
			const deadline=mission.arrivalResolved?mission.returnAt:mission.arrivalAt;
			// Existing battle handling may be asynchronous or blocked; do not hot-loop on past deadlines.
			if (positiveTime(deadline)) due.push(deadline>now?deadline:now+RESEARCH_WAIT_MS);
		}
	}
	if (auto) {
		const scienceFinish=profile.science?.activeStudy?.finishAt;
		if (positiveTime(scienceFinish)) due.push(scienceFinish>now?scienceFinish:now+RESEARCH_WAIT_MS);
		for (const cfg of profile.autoResearch ?? []) {
			if (!cfg.active) continue;
			if (positiveTime(cfg.retryAt)&&cfg.retryAt>now) due.push(cfg.retryAt);
			const possession=profile.possessions.find(p=>p.id===cfg.possessionId);
			const building=(possession?.buildings as unknown as PlayerBuilding[]|undefined)?.find(b=>b.id===cfg.buildingId);
			for (const time of [building?.researchers?.nextReadyAt,building?.constructionEndTime]) {
				if (positiveTime(time)&&time>now) due.push(time);
			}
		}
		// If there is no actual upcoming event, a slow safety retry handles
		// waiting for a future order/upgrade/science or temporarily unavailable map.
		if (!due.length) due.push(now+RESEARCH_WAIT_MS);
	}
	return due.length?Math.max(now,Math.ceil(Math.min(...due))):null;
}

import fs from 'fs';
import path from 'path';
import { createHash, randomBytes, randomUUID } from 'crypto';
import type { playerMission } from '../types/missions.types';
import type { playerProfile } from '../types/playerProfile.types';
import { upsertProfile } from '../storage/profiles.store';

export type ReportCategory = 'battle' | 'research';
export type ResearchReportFilter = string;
export type BattleReportFilter = 'monster' | 'player';

export function parseBattleReportFilter(value: unknown): BattleReportFilter | undefined {
	if (value === 'monster' || value === 'player') return value;
}

export function parseResearchReportFilter(value: unknown): ResearchReportFilter | undefined {
	if (value === 'found') return value;
	if (typeof value !== 'string' || value.length > 16 || !/^[1-9]\d*$/.test(value)) return;
	const level = Number(value);
	if (Number.isSafeInteger(level) && String(level) === value) return value;
}
export interface InboxReport {
	category?: ReportCategory; // Outbox metadata. Legacy reports are battle reports.
	id: string;
	title: string;
	text: string;
	createdAt: number;
}

export function mailbox(profile: playerProfile): string {
	if (!profile.inboxId) {
		profile.inboxId = randomUUID();
		upsertProfile(profile);
	}
	return profile.inboxId;
}

interface BattleSide {
	before?: { type: string; count: number }[];
	losses?: number[];
}
interface Outcome {
	success: boolean;
	winner?: string;
	error?: string;
	targetTitle?: string;
	rounds?: unknown[];
	attacker?: BattleSide;
	defender?: BattleSide;
	loot?: Record<string, number>;
	monsterDefeated?: boolean;
}

const units: Record<string, string> = {
	warrior: 'воины', horseman: 'всадники', archer: 'лучники', flying: 'летающие',
	porter: 'носильщики',
};
const resources: Record<string, string> = { wood: 'дерево', ore: 'руда', gold: 'золото' };

function army(side: BattleSide | undefined): string {
	return side?.before?.map((u, i) =>
		`${units[u.type] ?? u.type}: ${u.count} (−${side.losses?.[i] ?? 0})`
	).join(', ') || 'нет войск';
}

export function makeBattleReport(mission: playerMission, result: Outcome, isDefender = false): InboxReport {
	const from = mission.exitLocation;
	const to = mission.placeArrival;
	const outcome = !result.success ? 'Бой не состоялся' : result.winner === 'draw' ? 'Ничья'
		: result.winner === (isDefender ? 'b' : 'a') ? 'Победа' : 'Поражение';
	const target = String(result.targetTitle || to.titlePossession || to.cellKeyPossession);
	const battleTarget = mission.battleTarget;
	const isMonster = typeof battleTarget?.monsterId === 'number' && Number.isSafeInteger(battleTarget.monsterId) && battleTarget.monsterId > 0;
	const isPlayer = Number.isSafeInteger(battleTarget?.profileId) && Number.isSafeInteger(battleTarget?.possessionId);
	// The type is determined by the actual server-owned mission target, never a possession name.
	const battleType = isMonster ? 'Монстры' : isPlayer ? 'Игроки'
		: to.typePossession === 'Monster' ? 'Монстры' : to.typePossession === 'Ownership' ? 'Игроки' : undefined;
	const lines = [
		...(battleType ? ['Тип боя: ' + battleType] : []),
		`Откуда: ${from.titlePossession} (${from.cellKeyPossession})`,
		`Цель: ${target} (${to.cellKeyPossession})`,
	];
	if (result.success) {
		lines.push(`Раундов: ${result.rounds?.length ?? 0}`,
			`Атакующие: ${army(result.attacker)}`, `Защитники: ${army(result.defender)}`);
		const loot = Object.entries(result.loot ?? {}).filter(([, n]) => n > 0)
			.map(([type, count]) => `${resources[type] ?? type}: ${count}`).join(', ');
		lines.push(`Добыча: ${loot || 'нет'}`);
		if (result.monsterDefeated) lines.push('Логово зачищено.');
	} else lines.push(String(result.error || 'Не удалось провести бой'));
	return { id: randomUUID(), title: `${outcome}: ${target}`.slice(0, 250),
		text: lines.join('\n').slice(0, 4000), createdAt: Date.now() };
}

/** Queued in the same profile mutation as arrivalResolved. No network or eager save. */
export function publishResearchReport(profile: playerProfile, mission: playerMission & { researchId?: string },
	success: boolean, found: { name?: string; level?: number; newlyDiscovered?: boolean } | null | undefined, resolvedAt: number): void {
	const cell = mission.placeArrival.cellKeyPossession;
	const from = mission.exitLocation.cellKeyPossession;
	const stamp = mission.arrivalAt || resolvedAt;
	const hash = createHash('sha256').update(JSON.stringify([profile.id, from, cell, mission.startedAt, mission.arrivalAt])).digest('hex');
	const id = mission.researchId || [hash.slice(0,8), hash.slice(8,12), hash.slice(12,16), hash.slice(16,20), hash.slice(20,32)].join('-');
	if (profile.pendingInboxReports?.some(r => r.id === id && r.category === 'research')) return;
	const known = success && found?.newlyDiscovered === false;
	const status = !success ? 'Исследователь погиб' : known ? 'Владение монстров уже известно' : found ? 'Обнаружено владение монстров' : 'Ячейка исследована';
	const terrainNames: Record<string, string> = { Forest: 'Лес', Desert: 'Пустыня', Mountains: 'Горы', 'Dead Land': 'Мёртвые земли' };
	const terrain = terrainNames[mission.placeArrival.typePossession];
	const lines = ['Ячейка: ' + cell, 'Откуда: ' + from];
	if (success && typeof terrain === 'string') lines.push('Местность: ' + terrain);
	if (!success) lines.push('Исследование не завершено.');
	else if (found) lines.push((known ? 'Владение монстров уже известно' : found.name?.trim() || 'Владение монстров') + (found.level ? ' · уровень ' + found.level : ''));
	else lines.push('Владений монстров не обнаружено.');
	enqueueReport(profile, { id, category: 'research', title: status + ' · ' + cell,
		text: lines.join('\n'), createdAt: stamp }, false);
}

function gatewayKey(): string {
	const keyFile = process.env.INBOX_KEY_FILE || path.resolve(__dirname, '../../../services/saves/inbox.key');
	try { return fs.readFileSync(keyFile, 'utf8').trim(); }
	catch (err) {
		if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
	}
	fs.mkdirSync(path.dirname(keyFile), { recursive: true });
	const key = randomBytes(32).toString('hex');
	try { fs.writeFileSync(keyFile, key, { flag: 'wx', mode: 0o600 }); }
	catch (err) {
		if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
		return fs.readFileSync(keyFile, 'utf8').trim();
	}
	return key;
}

export type ReportDeletion = { ids: string[] } | { all: true };
const reportId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function parseReportDeletion(value: unknown): ReportDeletion | undefined {
	if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1) return;
	if ('all' in value && value.all === true) return { all: true };
	if ('ids' in value && Array.isArray(value.ids) && value.ids.length > 0 && value.ids.length <= 200 &&
		value.ids.every(id => typeof id === 'string' && id.length === 36 && reportId.test(id))) {
		return { ids: [...new Set<string>(value.ids)] };
	}
}

async function mailboxRequest(id: string, category: ReportCategory, action: '' | '/delete', body?: object, filter?: ResearchReportFilter) {
	const url = new URL(process.env.INBOX_SERVICE_URL || 'http://127.0.0.1:8083');
	if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
		throw new Error('Inbox service must be on loopback');
	url.pathname = `/mailboxes/${encodeURIComponent(id)}/${category}-reports${action}`;
	url.search = '';
	if (filter !== undefined) url.searchParams.set(category === 'battle' ? 'type' : 'level', filter);
	const response = await fetch(url, { method: body ? 'POST' : 'GET', redirect: 'error',
		headers: { 'x-inbox-key': gatewayKey(), 'Content-Type': 'application/json' },
		body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(2500) });
	if (!response.ok) throw new Error(`Inbox service HTTP ${response.status}`);
	return response;
}

function request(id: string, report?: InboxReport, category: ReportCategory = report?.category ?? 'battle') {
	return mailboxRequest(id, category, '', report ? {
		id: report.id, title: report.title, text: report.text, createdAt: report.createdAt,
	} : undefined);
}

// The outbox lives on the same saved profile as the resolved mission. A service
// outage must not replay a battle, duplicate loot, or block the army's return.
export function enqueueReport(profile: playerProfile, report: InboxReport, persist = true): void {
	profile.inboxId ??= randomUUID();
	(profile.pendingInboxReports ??= []).push(report);
	if (persist) upsertProfile(profile);
}

// Reports created by the leased research handler are not deliverable until
// its authoritative profile snapshot has been saved successfully.
const uncommittedResearch=new WeakSet<InboxReport>();
export function deferResearchDelivery(profile:playerProfile,previous:ReadonlySet<InboxReport>):void {
	for(const report of profile.pendingInboxReports??[]) if(report.category==='research'&&!previous.has(report)) uncommittedResearch.add(report);
}
export function commitResearchDelivery(profile:playerProfile):void {
	for(const report of profile.pendingInboxReports??[]) uncommittedResearch.delete(report);
}

const deliveries = new WeakMap<playerProfile, Map<ReportCategory, Promise<void>>>();
const categoryOf = (report: InboxReport): ReportCategory => report.category ?? 'battle';

async function flushCategory(profile: playerProfile, stillActive: () => boolean, category: ReportCategory): Promise<void> {
	let active = deliveries.get(profile);
	if (!active) {
		active = new Map();
		deliveries.set(profile, active);
	}
	const pending = active.get(category);
	if (pending) return pending;
	const run = (async () => {
		const id = mailbox(profile);
		while (stillActive()) {
			const batch = profile.pendingInboxReports?.filter(r => categoryOf(r) === category && !uncommittedResearch.has(r)).slice(0, 25);
			if (!batch?.length) return;
			for (const report of batch) {
				if (!stillActive()) return;
				await request(id, report);
			}
			if (!stillActive()) return; // A deleted profile must not be re-created by stale delivery.
			const sent = new Set(batch);
			// A concurrent category delivery or new enqueue may have updated the outbox.
			// Always filter the current queue, retaining every other category.
			profile.pendingInboxReports = profile.pendingInboxReports?.filter(r => !sent.has(r));
			upsertProfile(profile);
		}
	})();
	active.set(category, run);
	try { await run; } finally { active.delete(category); }
}

export async function flushReports(profile: playerProfile, stillActive: () => boolean): Promise<void> {
	if (!profile.pendingInboxReports?.length) return;
	// Both feeds attempt delivery even when one category is temporarily unavailable.
	const results = await Promise.allSettled((['battle', 'research'] as const).map(category =>
		profile.pendingInboxReports?.some(r => categoryOf(r) === category)
			? flushCategory(profile, stillActive, category) : Promise.resolve()));
	const failure = results.find(result => result.status === 'rejected');
	if (failure?.status === 'rejected') throw failure.reason;
}

type InboxPage = { reports: InboxReport[]; levels?: number[]; filter?: ResearchReportFilter | null };

export async function listReports(profile: playerProfile, stillActive: () => boolean, category: ReportCategory = 'battle',
	filter?: ResearchReportFilter): Promise<InboxPage> {
	if (profile.pendingInboxReports?.some(r => categoryOf(r) === category))
		await flushCategory(profile, stillActive, category);
	if (!stillActive()) throw new Error('Inactive mailbox');
	const result = await (await mailboxRequest(mailbox(profile), category, '', undefined, filter)).json() as InboxPage | null;
	if (category === 'battle' && filter === undefined) return result as InboxPage;
	// Old Rust builds may return the unfiltered feed, yet silently ignore query parameters.
	// Only a matching receipt with valid full-history metadata confirms a filtered response.
	if (!result || !Array.isArray(result.reports) || result.reports.length > 200 ||
		!result.reports.every(r => r && typeof r.id === 'string' && reportId.test(r.id) &&
			typeof r.title === 'string' && typeof r.text === 'string' && Number.isSafeInteger(r.createdAt))) {
		throw new Error('Invalid inbox page');
	}
	if (category === 'battle') {
		if (result.filter !== filter) throw new Error('Invalid battle inbox filter receipt');
		return { reports: result.reports, filter };
	}
	if (filter === undefined && result.levels === undefined && result.filter === undefined)
		return { reports: result.reports };
	if (result.filter !== (filter ?? null) || !Array.isArray(result.levels) ||
		!result.levels.every((level, index, levels) => Number.isSafeInteger(level) && level > 0 &&
			(index === 0 || level > levels[index - 1]))) {
		throw new Error('Invalid research inbox filter receipt');
	}
	return { reports: result.reports, levels: result.levels, filter: result.filter };
}

/** The receipt and refreshed page are produced in one locked Rust-side mutation. */
export async function deleteReports(profile: playerProfile, category: ReportCategory, deletion: ReportDeletion,
	active: () => boolean, authorized: () => boolean): Promise<{ deleted: number; reports: InboxReport[] } | undefined> {
	// Flush only this feed. Uncommitted research events are not yet reports.
	if (profile.pendingInboxReports?.some(r => categoryOf(r) === category && !uncommittedResearch.has(r)))
		await flushCategory(profile, active, category);
	if (!authorized()) return;
	const response = await mailboxRequest(mailbox(profile), category, '/delete', deletion);
	const result = await response.json() as { deleted?: number; reports?: InboxReport[] } | null;
	if (!result || typeof result.deleted !== 'number' || !Number.isSafeInteger(result.deleted) || result.deleted < 0 ||
		!Array.isArray(result.reports) || result.reports.length > 200 ||
		!result.reports.every(r => r && typeof r.id === 'string' && reportId.test(r.id) &&
			typeof r.title === 'string' && typeof r.text === 'string' && Number.isSafeInteger(r.createdAt))) {
		throw new Error('Invalid inbox deletion receipt');
	}
	return { deleted: result.deleted, reports: result.reports };
}

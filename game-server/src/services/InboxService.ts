import fs from 'fs';
import path from 'path';
import { randomBytes, randomUUID } from 'crypto';
import type { playerMission } from '../types/missions.types';
import type { playerProfile } from '../types/playerProfile.types';
import { upsertProfile } from '../storage/profiles.store';

export interface InboxReport {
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
	const lines = [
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

async function request(id: string, report?: InboxReport) {
	const url = new URL(process.env.INBOX_SERVICE_URL || 'http://127.0.0.1:8083');
	if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
		throw new Error('Inbox service must be on loopback');
	url.pathname = `/mailboxes/${encodeURIComponent(id)}/battle-reports`;
	const response = await fetch(url, { method: report ? 'POST' : 'GET', redirect: 'error',
		headers: { 'x-inbox-key': gatewayKey(), 'Content-Type': 'application/json' },
		body: report ? JSON.stringify(report) : undefined, signal: AbortSignal.timeout(2500) });
	if (!response.ok) throw new Error(`Inbox service HTTP ${response.status}`);
	return response;
}

// The outbox lives on the same saved profile as the resolved mission. A service
// outage must not replay a battle, duplicate loot, or block the army's return.
export function enqueueReport(profile: playerProfile, report: InboxReport, persist = true): void {
	profile.inboxId ??= randomUUID();
	(profile.pendingInboxReports ??= []).push(report);
	if (persist) upsertProfile(profile);
}

const deliveries = new WeakMap<playerProfile, Promise<void>>();
export async function flushReports(profile: playerProfile, stillActive: () => boolean): Promise<void> {
	const active = deliveries.get(profile);
	if (active) return active;
	if (!profile.pendingInboxReports?.length) return;
	const run = (async () => {
		const id = mailbox(profile);
		while (stillActive() && profile.pendingInboxReports?.length) {
			const batch = profile.pendingInboxReports.slice(0, 25);
			for (const report of batch) await request(id, report);
			if (!stillActive()) return; // A deleted profile must not be re-created by a stale delivery.
			const sent = new Set(batch.map(r => r.id));
			profile.pendingInboxReports = profile.pendingInboxReports.filter(r => !sent.has(r.id));
			upsertProfile(profile);
		}
	})();
	deliveries.set(profile, run);
	try { await run; } finally { deliveries.delete(profile); }
}

export async function listReports(profile: playerProfile, stillActive: () => boolean): Promise<{ reports: InboxReport[] }> {
	await flushReports(profile, stillActive);
	if (!stillActive()) throw new Error('Inactive mailbox');
	return await (await request(mailbox(profile))).json() as { reports: InboxReport[] };
}

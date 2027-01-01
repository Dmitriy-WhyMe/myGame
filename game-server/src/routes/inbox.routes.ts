import type express from 'express';
import type { GameService } from '../services/GameService';
import { endInboxSession, inboxIdentity } from '../services/InboxSession';
import { deleteReports, listReports, parseReportDeletion, parseResearchReportFilter, parseBattleReportFilter } from '../services/InboxService';
import { loadProfilesSafe } from '../storage/profiles.store';

export function resolveOwner(req: express.Request, game: GameService) {
	const session = inboxIdentity(req);
	if (!session) return;
	let profile = game.getProfile(session.profileId);
	// A persisted cookie may reach the gateway before the first game WebSocket.
	if (!profile) {
		const stored = loadProfilesSafe().profiles.find(p => p.id === session.profileId && p.inboxId === session.inboxId);
		if (stored) {
			game.createProfile(stored);
			profile = game.getProfile(session.profileId);
		}
	}
	if (!profile || profile.inboxId !== session.inboxId) return;
	const active = () => game.getProfile(session.profileId) === profile && profile.inboxId === session.inboxId;
	const authorized = () => {
		const current = inboxIdentity(req);
		return active() && current?.profileId === session.profileId && current.inboxId === session.inboxId;
	};
	return { profile, active, authorized };
}

export function registerInboxRoutes(app: express.Application, game: GameService): void {
	app.post('/api/inbox/logout', (req, res) => {
		endInboxSession(req, res); res.sendStatus(204);
	});
	const unauthorized = (res: express.Response) => res.status(401).json({ error: 'Войдите в игру для доступа к отчётам' });
	for (const category of ['battle', 'research'] as const) {
		const base = '/api/inbox/reports/' + category;
		app.get(base, async (req, res) => {
			res.set('Cache-Control', 'no-store');
			try {
				const owner = resolveOwner(req, game);
				if (!owner) { unauthorized(res); return; }
				const filter = category === 'research' ? parseResearchReportFilter(req.query.level) : parseBattleReportFilter(req.query.type);
				if (Object.keys(req.query).length &&
					(Object.keys(req.query).length !== 1 || filter === undefined)) {
					res.status(400).json({ error: 'Некорректный фильтр отчётов' }); return;
				}
				const result = await listReports(owner.profile, owner.active, category, filter);
				if (!owner.authorized()) { unauthorized(res); return; }
				res.json(result);
			} catch {
				res.status(503).json({ error: 'Сервис отчётов временно недоступен' });
			}
		});
		app.post(base + '/delete', async (req, res) => {
			res.set('Cache-Control', 'no-store');
			try {
				const owner = resolveOwner(req, game);
				if (!owner) { unauthorized(res); return; }
				const deletion = req.is('application/json') && !Object.keys(req.query).length && parseReportDeletion(req.body);
				if (!deletion) { res.status(400).json({ error: 'Укажите выбранные отчёты или удаление всех отчётов раздела' }); return; }
				const result = await deleteReports(owner.profile, category, deletion, owner.active, owner.authorized);
				if (!result || !owner.authorized()) { unauthorized(res); return; }
				res.json(result);
			} catch {
				res.status(503).json({ error: 'Не удалось подтвердить удаление отчётов. Обновите список и попробуйте ещё раз.' });
			}
		});
	}
}

import type express from 'express';
import type { GameService } from '../services/GameService';
import { endInboxSession, inboxIdentity } from '../services/InboxSession';
import { listReports } from '../services/InboxService';
import { loadProfilesSafe } from '../storage/profiles.store';

export function registerInboxRoutes(app: express.Application, game: GameService): void {
	app.post('/api/inbox/logout', (req, res) => {
		endInboxSession(req, res); res.sendStatus(204);
	});
	for (const category of ['battle', 'research'] as const) app.get('/api/inbox/reports/' + category, async (req, res) => {
		res.set('Cache-Control', 'no-store');
		try {
			const session = inboxIdentity(req);
			if (!session) { res.status(401).json({ error: 'Войдите в игру для просмотра отчётов' }); return; }
			// A persisted session may arrive before the first game WebSocket after a Node restart.
			let profile = game.getProfile(session.profileId);
			if (!profile) {
				const stored = loadProfilesSafe().profiles.find(p => p.id === session.profileId && p.inboxId === session.inboxId);
				if (stored) {
					game.createProfile(stored);
					profile = game.getProfile(session.profileId);
				}
			}
			if (!profile || profile.inboxId !== session.inboxId) {
				res.status(401).json({ error: 'Войдите в игру для просмотра отчётов' }); return;
			}
			const active = () => game.getProfile(session.profileId) === profile;
			const result = await listReports(profile, active, category);
			if (!active() || !inboxIdentity(req)) { res.sendStatus(401); return; }
			res.json(result);
		} catch {
			res.status(503).json({ error: 'Сервис отчётов временно недоступен' });
		}
	});
}

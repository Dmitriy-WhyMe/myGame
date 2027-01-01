import type express from 'express';
import type { GameService } from '../services/GameService';
import { inboxIdentity } from '../services/InboxSession';
import { loadProfilesSafe } from '../storage/profiles.store';

/** Owner-only controls, under the existing /api/inbox session cookie path. */
export function registerResearchAutoRoutes(app: express.Application, game: GameService): void {
	const owner = (req: express.Request) => {
		const session = inboxIdentity(req);
		if (!session) return;
		const saved = loadProfilesSafe().profiles.find(p => p.id === session.profileId && p.inboxId === session.inboxId);
		if (!saved) return;
		let profile=game.getProfile(session.profileId);
		if (!profile) { game.createProfile(saved); profile=game.getProfile(session.profileId); }
		if (profile?.inboxId === session.inboxId) return profile;
	};
	app.get('/api/inbox/research-auto',(req,res) => {
		res.set('Cache-Control','no-store');
		try {
			const profile=owner(req);
			if (!profile) return res.sendStatus(401);
			return res.json(game.getResearchAuto(profile.id));
		} catch { return res.sendStatus(503); }
	});
	app.post('/api/inbox/research-auto',(req,res) => {
		res.set('Cache-Control','no-store');
		try {
			const profile=owner(req);
			if (!profile) return res.sendStatus(401);
			const result=game.setResearchAuto(profile.id,req.body);
			return result.success ? res.json(result.data) : res.status(400).json({error:result.error});
		} catch { return res.sendStatus(503); }
	});
}

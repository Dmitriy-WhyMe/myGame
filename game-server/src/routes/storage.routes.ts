import type express from 'express';
import type { GameService } from '../services/GameService';
import { isStorageAllocation } from '../core/storageAllocation';
import { resolveOwner } from './inbox.routes';

export function registerStorageRoutes(app: express.Application, game: GameService): void {
	app.post('/api/inbox/storage-allocation', (req, res) => {
		res.set('Cache-Control', 'no-store');
		try {
			const owner = resolveOwner(req, game);
			if (!owner) { res.status(401).json({error:'Войдите в игру снова'}); return; }
			const body = req.body;
			if (!req.is('application/json') || Object.keys(req.query).length || !body || typeof body !== 'object'
				|| Array.isArray(body) || Object.keys(body).length !== 2 || !Number.isSafeInteger(body.possessionId)
				|| body.possessionId <= 0 || !isStorageAllocation(body.allocation)) {
				res.status(400).json({error:'Укажите три доли склада, в сумме 100 %'}); return;
			}
			// Compare the viewed account but never use this header to select a profile.
			if (req.get('X-Game-Profile-Id') !== String(owner.profile.id)) {
				res.status(409).json({error:'Аккаунт изменился. Откройте здание заново'}); return;
			}
			const data = game.setStorageAllocation(owner.profile.id, body.possessionId, body.allocation);
			if (!data) { res.status(409).json({error:'Владение изменилось. Откройте здание заново'}); return; }
			res.json({success:true, data});
		} catch {
			res.status(503).json({error:'Не удалось сохранить распределение склада'});
		}
	});
}

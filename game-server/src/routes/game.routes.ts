// src/routes/game.routes.ts
import { inboxIdentity } from '../services/InboxSession';
import type express from 'express';
import type { GameController } from '../api/controllers/GameController';

export function registerGameRoutes(
	app: express.Application,
	gameController: GameController
) {
	app.get('/api/game/state', (req, res) => {
		(req as any).body = (req as any).body || {};
		if (typeof (req.query as any).profileId !== 'undefined') {
			(req as any).body.profileId = Number((req.query as any).profileId);
		}
		return gameController.getGameState(req as any, res as any);
	});

	app.post('/api/game/buildings/construct', gameController.constructBuilding);
	app.post('/api/game/buildings/upgrade', gameController.upgradeBuilding);
	app.post('/api/game/buildings/delete', gameController.deleteBuilding);
	app.post('/api/game/buildings/complete', gameController.completeBuilding);
	app.post(
		'/api/game/buildings/researchers/order',
		gameController.orderResearchers
	);
	app.post('/api/game/buildings/spies/order', gameController.orderSpies);
	app.post(
			'/api/game/buildings/shadow-guards/order',
			gameController.orderShadowGuards
		);
	app.post(
			'/api/game/buildings/porters/order',
			gameController.orderPorters
		);
	app.post(
			'/api/game/buildings/warriors/order',
			gameController.orderWarriors
		);
	app.post(
			'/api/game/buildings/horsemen/order',
			gameController.orderHorsemen
		);
	app.post(
			'/api/game/buildings/archers/order',
			gameController.orderArchers
		);
	app.post(
			'/api/game/buildings/flying/order',
			gameController.orderFlying
		);
	// Monster actions require the same verified player session as the private map.
	// Legacy PvP routes must not allow a supplied profileId to probe another player's discoveries.
	const ownedMonsterAction: express.RequestHandler = (req, res, next) => {
		try {
			const session = inboxIdentity(req);
			if (!session || session.profileId !== req.body?.profileId ||
				req.app.locals.gameService.getProfile(session.profileId)?.inboxId !== session.inboxId) {
				res.status(401).json({ success: false, error: 'Войдите в игру снова' }); return;
			}
			next();
		} catch { res.sendStatus(503); }
	};
	const legacyPlayerAction: express.RequestHandler = (req, res, next) => {
		if (req.body?.targetMonsterId !== undefined) {
			res.status(404).json({ success: false, error: 'Владение монстров не найдено' }); return;
		}
		next();
	};
	app.post('/api/inbox/spies/spy', ownedMonsterAction, gameController.spyPossession);
	app.post('/api/inbox/battle/attack', ownedMonsterAction, gameController.startBattleMission);
	app.post('/api/game/spies/spy', legacyPlayerAction, gameController.spyPossession);
	app.post('/api/game/battle/attack', legacyPlayerAction, gameController.startBattleMission);
	app.post(
		'/api/game/researchers/cell-research',
		gameController.startCellResearch
	);
	app.post('/api/game/resources/update', gameController.updateResources);
}

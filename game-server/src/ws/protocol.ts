// src/ws/protocol.ts

import { WebSocketServer, WebSocket } from 'ws';
import { GameService } from '../services/GameService';
import type { WSWithProfile } from './index';

type Deps = {
	wss: WebSocketServer;
	gameService: GameService;
	ensureProfileInMemory: (profileId: number) => boolean;
};

export function createWsProtocol(deps: Deps) {
	const { wss, gameService, ensureProfileInMemory } = deps;

	function broadcastGameUpdate(profileId: number) {
		const gameState = gameService.getGameState(profileId);

		wss.clients.forEach((clientBase) => {
			const client = clientBase as WSWithProfile;
			if (client.readyState !== WebSocket.OPEN) return;
			if (client.profileId !== profileId) return;

			client.send(
				JSON.stringify({
					type: 'game-update',
					data: gameState,
					timestamp: Date.now(),
				})
			);
		});
	}

	function onConnection(ws: WSWithProfile, req: any) {
		try {
			const url = new URL(req.url || '', `http://${req.headers.host}`);
			const profileIdRaw = url.searchParams.get('profileId');
			const profileId = profileIdRaw ? Number(profileIdRaw) : undefined;
			if (typeof profileId === 'number' && Number.isFinite(profileId)) {
				ws.profileId = profileId;
			}
		} catch {
			// ignore
		}

		const sendError = (message: string) => {
			if (ws.readyState !== WebSocket.OPEN) return;
			ws.send(JSON.stringify({ type: 'error', message }));
		};

		const ensurePid = (): number | null => {
			const pid = ws.profileId;
			if (typeof pid !== 'number') {
				sendError('profileId required');
				return null;
			}
			if (!ensureProfileInMemory(pid)) {
				sendError('Profile not found');
				return null;
			}
			return pid;
		};

		const sendGameUpdate = () => {
			const pid = ensurePid();
			if (pid === null) return;

			const gameState = gameService.getGameState(pid);
			if (ws.readyState === WebSocket.OPEN) {
				ws.send(
					JSON.stringify({
						type: 'game-update',
						data: gameState,
						timestamp: Date.now(),
					})
				);
			}
		};

		const interval = setInterval(sendGameUpdate, 1000);

		ws.on('message', (data) => {
			try {
				const parsed = JSON.parse(data.toString());
				const profileId = ensurePid();
				if (profileId === null) return;

				switch (parsed.type) {
					case 'construct-building': {
						const { buildingId, location, cellPosition } = parsed.data;
						const result = gameService.constructBuilding(
							profileId,
							buildingId,
							location,
							cellPosition
						);
						if (!result.success)
							return sendError(result.error || 'Ошибка строительства');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'upgrade-building': {
						const { buildingId } = parsed.data;
						const result = gameService.upgradeBuilding(profileId, buildingId);
						if (!result.success)
							return sendError(result.error || 'Ошибка улучшения');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'complete-building': {
						const { buildingId } = parsed.data;
						const result = gameService.completeBuilding(profileId, buildingId);
						if (!result.success)
							return sendError(result.error || 'Ошибка завершения');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'delete-building': {
						const { buildingId } = parsed.data;
						const result = gameService.deleteBuilding(profileId, buildingId);
						if (!result.success)
							return sendError(result.error || 'Ошибка удаления');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'update-resource': {
						const { type, amount } = parsed.data;
						const result = gameService.updateResource(profileId, type, amount);
						if (!result.success)
							return sendError(result.error || 'Ошибка ресурсов');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'start-cell-research': {
						const { cellKey, speedMode } = parsed.data;
						const result = gameService.startCellResearch(
							profileId,
							cellKey,
							speedMode
						);
						if (!result.success)
							return sendError(result.error || 'Ошибка исследования клетки');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'order-researchers': {
						const { buildingId, count } = parsed.data;
						const result = gameService.orderResearchers(
							profileId,
							buildingId,
							count
						);
						if (!result.success)
							return sendError(result.error || 'Ошибка заказа исследователей');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'order-spies': {
						const { buildingId, count } = parsed.data;
						const result = gameService.orderSpies(profileId, buildingId, count);
						if (!result.success)
							return sendError(result.error || 'Ошибка заказа шпионов');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'order-shadow-guards': {
						const { buildingId, count } = parsed.data;
						const result = gameService.orderShadowGuards(
							profileId,
							buildingId,
							count
						);
						if (!result.success)
							return sendError(result.error || 'Ошибка заказа теневых стражей');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'spy-possession': {
						const { targetProfileId, targetPossessionId, count } = parsed.data;
						const result = gameService.spyPossession(
							profileId,
							targetProfileId,
							targetPossessionId,
							count
						);
						if (!result.success)
							return sendError(result.error || 'Ошибка шпионажа');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'select-science': {
						const { scienceId } = parsed.data;
						const result = gameService.selectScience(profileId, scienceId);
						if (!result.success)
							return sendError(result.error || 'РћС€РёР±РєР° РІС‹Р±РѕСЂР° РЅР°СѓРєРё');
						broadcastGameUpdate(profileId);
						break;
					}

					case 'get-game-state':
						sendGameUpdate();
						break;

					case 'ping':
						ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
						break;

					default:
						sendError('Unknown message type');
				}
			} catch (e) {
				console.error('WS message error:', e);
				sendError('Ошибка обработки запроса');
			}
		});

		ws.on('close', () => clearInterval(interval));
		ws.on('error', () => clearInterval(interval));

		setTimeout(sendGameUpdate, 100);
	}

	return { onConnection };
}

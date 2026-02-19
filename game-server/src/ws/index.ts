// src/ws/index.ts
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import type { GameService } from '../services/GameService';
import { ensureProfileInMemoryFactory } from '../domain/profile.ensure';
import { createWsProtocol } from './protocol';

export type WSWithProfile = WebSocket & { profileId?: number };

export function setupWebSocket(
	server: http.Server,
	deps: { gameService: GameService }
) {
	const wss = new WebSocketServer({ server, path: '/ws' });

	const ensureProfileInMemory = ensureProfileInMemoryFactory(deps.gameService);
	const protocol = createWsProtocol({
		wss,
		gameService: deps.gameService,
		ensureProfileInMemory,
	});

	wss.on('connection', (wsBase, req) =>
		protocol.onConnection(wsBase as WSWithProfile, req)
	);

	console.log('✅ WebSocket сервер запущен');
	return wss;
}

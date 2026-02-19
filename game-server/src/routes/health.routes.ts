// src/routes/health.routes.ts
import type express from 'express';

export function registerHealthRoutes(app: express.Application) {
	app.get('/health', (_req, res) => {
		res.status(200).json({
			status: 'ok',
			timestamp: new Date().toISOString(),
			uptime: process.uptime(),
		});
	});
}

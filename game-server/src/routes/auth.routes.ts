// src/routes/auth.routes.ts
import type express from 'express';
import type { createAuthController } from '../api/controllers/AuthController';

export function registerAuthRoutes(
	app: express.Application,
	authController: ReturnType<typeof createAuthController>
) {
	app.post('/api/auth/register', authController.register);
	app.post('/api/auth/login', authController.login);
	app.post('/api/auth/delete', authController.deleteProfile);
}

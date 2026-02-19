// src/routes/profile.routes.ts
import type express from 'express';
import type { ProfileController } from '../api/controllers/ProfileController';

export function registerProfileRoutes(
	app: express.Application,
	profileController: ProfileController
) {
	app.post(
		'/api/profile/possessions/active',
		profileController.setActivePossession
	);
}

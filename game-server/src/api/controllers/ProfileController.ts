// src/api/controllers/ProfileController.ts
import { Request, Response } from 'express';

import { GameService } from '../../services/GameService';
import { loadProfilesSafe, upsertProfile } from '../../storage/profiles.store';
import { playerProfile } from '../../types/playerProfile.types';

interface SetActivePossessionBody {
	profileId: number;
	possessionId: number;
}

function normalizePossessionsActive(profile: playerProfile): boolean {
	const possessions = profile.possessions;
	if (!Array.isArray(possessions) || possessions.length === 0) return false;

	let activeIndex = possessions.findIndex((p) => p.active === true);
	if (activeIndex < 0) activeIndex = 0;

	let changed = false;
	for (let i = 0; i < possessions.length; i += 1) {
		const next = i === activeIndex;
		if (possessions[i].active !== next) {
			possessions[i].active = next;
			changed = true;
		}
	}

	return changed;
}

function setActivePossession(
	profile: playerProfile,
	possessionId: number
): boolean {
	const possessions = profile.possessions;
	if (!Array.isArray(possessions) || possessions.length === 0) return false;

	const idx = possessions.findIndex((p) => p.id === possessionId);
	if (idx < 0) return false;

	let changed = false;
	for (let i = 0; i < possessions.length; i += 1) {
		const next = i === idx;
		if (possessions[i].active !== next) {
			possessions[i].active = next;
			changed = true;
		}
	}

	return changed;
}

export class ProfileController {
	constructor(private readonly gameService: GameService) {}

	private getOrLoadProfile(profileId: number): playerProfile | undefined {
		const inMemory = this.gameService.getProfile(profileId);
		if (inMemory) return inMemory;

		const db = loadProfilesSafe();
		const stored = db.profiles.find((p) => p.id === profileId);
		if (!stored) return undefined;

		const normalized = normalizePossessionsActive(stored);
		if (normalized) upsertProfile(stored);

		this.gameService.createProfile(stored);
		return stored;
	}

	public setActivePossession = (req: Request, res: Response): Response => {
		try {
			const body = req.body as Partial<SetActivePossessionBody>;
			const profileId = body.profileId;
			const possessionId = body.possessionId;

			if (typeof profileId !== 'number' || typeof possessionId !== 'number') {
				return res.status(400).json({
					success: false,
					error: 'profileId и possessionId обязательны',
				});
			}

			const profile = this.getOrLoadProfile(profileId);
			if (!profile) {
				return res.status(404).json({
					success: false,
					error: `Профиль ${profileId} не найден`,
				});
			}

			if (
				!Array.isArray(profile.possessions) ||
				profile.possessions.length === 0
			) {
				return res.status(400).json({
					success: false,
					error: 'У профиля нет поселений',
				});
			}

			const ok = profile.possessions.some((p) => p.id === possessionId);
			if (!ok) {
				return res.status(404).json({
					success: false,
					error: `Поселение ${possessionId} не найдено`,
				});
			}

			const changed = setActivePossession(profile, possessionId);
			if (changed) upsertProfile(profile);

			return res.json({
				success: true,
				data: {
					profile,
					possessions: profile.possessions,
				},
			});
		} catch (e) {
			console.error('setActivePossession error:', e);
			return res
				.status(500)
				.json({
					success: false,
					error: 'Не удалось переключить активное поселение',
				});
		}
	};
}

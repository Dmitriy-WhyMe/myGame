// src/storage/profiles.store.ts

import fs from 'fs';
import path from 'path';
import { playerProfile } from '../types/playerProfile.types';

const PROFILES_FILE = path.resolve(__dirname, '..', 'data', 'profiles.json');

export type ProfilesFileSchema = {
	profiles: playerProfile[];
};

function ensureProfilesFile(): void {
	if (!fs.existsSync(PROFILES_FILE)) {
		const empty: ProfilesFileSchema = { profiles: [] };
		fs.mkdirSync(path.dirname(PROFILES_FILE), { recursive: true });
		fs.writeFileSync(PROFILES_FILE, JSON.stringify(empty, null, 2));
	}
}

export function loadProfilesSafe(): ProfilesFileSchema {
	try {
		ensureProfilesFile();

		const raw = fs.readFileSync(PROFILES_FILE, 'utf-8');
		const parsed = JSON.parse(raw);

		if (!parsed || !Array.isArray(parsed.profiles)) {
			return { profiles: [] };
		}

		return {
			profiles: parsed.profiles as playerProfile[],
		};
	} catch (error) {
		console.error('[profiles.store] Ошибка чтения profiles.json:', error);
		return { profiles: [] };
	}
}

export function saveProfiles(data: ProfilesFileSchema): void {
	try {
		ensureProfilesFile();
		fs.writeFileSync(PROFILES_FILE, JSON.stringify(data, null, 2));
	} catch (error) {
		console.error('[profiles.store] Ошибка записи profiles.json:', error);
	}
}

export function upsertProfile(profile: playerProfile): void {
	const data = loadProfilesSafe();
	const index = data.profiles.findIndex((p) => p.id === profile.id);

	if (index === -1) {
		data.profiles.push(profile);
	} else {
		data.profiles[index] = profile;
	}

	saveProfiles(data);
}

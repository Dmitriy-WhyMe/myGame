// src/storage/users.store.ts
import fs from 'fs';
import path from 'path';
import { PlayerRace } from '../types/playerProfile.types';

const USERS_FILE = path.resolve(__dirname, '..', 'data', 'users.json');

export type UsersFileSchema = {
	users: Array<{
		id: number;
		login: string;
		password: string;
		race: PlayerRace;
	}>;
};

export function loadUsersSafe(): UsersFileSchema {
	try {
		if (!fs.existsSync(USERS_FILE)) return { users: [] };
		const raw = fs.readFileSync(USERS_FILE, 'utf-8');
		const parsed = JSON.parse(raw);
		if (!parsed || !Array.isArray(parsed.users)) return { users: [] };
		return parsed;
	} catch {
		return { users: [] };
	}
}

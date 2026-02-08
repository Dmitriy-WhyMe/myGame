// AuthController.ts

import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { GameService } from '../../services/GameService';
import {
	PlayerRace,
	Possession,
	Teraine,
	TypePossession,
	playerProfile,
} from '../../types/playerProfile.types';
import { getVarsResource } from '../../config/resource/loader';

const USERS_FILE = path.resolve(__dirname, '../../data/users.json');

interface UserAuthData {
	id: number;
	login: string;
	password: string;
	race: PlayerRace;
}

interface UsersFileSchema {
	users: UserAuthData[];
}

function ensureUsersFile(): void {
	if (!fs.existsSync(USERS_FILE)) {
		const empty: UsersFileSchema = { users: [] };
		fs.mkdirSync(path.dirname(USERS_FILE), { recursive: true });
		fs.writeFileSync(USERS_FILE, JSON.stringify(empty, null, 2));
	}
}

function loadUsers(): UsersFileSchema {
	ensureUsersFile();
	try {
		const parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8'));
		if (!parsed || !Array.isArray(parsed.users)) return { users: [] };
		return parsed as UsersFileSchema;
	} catch {
		return { users: [] };
	}
}

function saveUsers(data: UsersFileSchema) {
	ensureUsersFile();
	fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2));
}

function getNextUserId(data: UsersFileSchema): number {
	if (!data.users.length) return 1;
	return Math.max(...data.users.map((u) => u.id)) + 1;
}

function buildDefaultPossession(title: string): Possession {
	const now = Date.now();
	const { resource } = getVarsResource();

	return {
		id: 1,
		title: title || 'Поселение',
		type: TypePossession.Ownership,
		numberOfCells: 51,
		mainBuildingLvl: 1,
		teraine: Teraine.Forest,
		buildings: [],
		people: {
			count: resource.basePeople,
			totalCount: resource.basePeople,
			workersOccupied: 0,
			// ✅ FIX: добавили для строителей
			buildersOccupied: 0,
			productionPerHour: resource.basePeopleProductionPerHour,
			maxCapacity: resource.basePeopleMaxCapacity,
			lastUpdated: now,
		},
		resources: {
			ore: {
				count: resource.baseOre,
				productionPerHour: resource.baseOreProductionPerHour,
				maxCapacity: 0,
				lastUpdated: now,
			},
			gold: {
				count: resource.baseGold,
				productionPerHour: resource.baseGoldProductionPerHour,
				maxCapacity: 0,
				lastUpdated: now,
			},
			wood: {
				count: resource.baseWood,
				productionPerHour: resource.baseWoodProductionPerHour,
				maxCapacity: 0,
				lastUpdated: now,
			},
		},
	};
}

function buildDefaultProfile(
	userId: number,
	race: PlayerRace,
	title: string
): playerProfile {
	return {
		id: userId,
		race,
		rating: 0,
		availableBuildings: [],
		possessions: [buildDefaultPossession(title)],
	};
}

export function createAuthController(gameService: GameService) {
	const register = (req: Request, res: Response): any => {
		try {
			const { login, password, race, title } = req.body as any;

			if (!login || !password || !race || !title) {
				return res
					.status(400)
					.json({ success: false, error: 'Missing fields' });
			}

			const data = loadUsers();

			if (data.users.find((u) => u.login === login)) {
				return res
					.status(400)
					.json({ success: false, error: 'User already exists' });
			}

			let userId = getNextUserId(data);

			// ВАЖНО: если сервер уже держит в памяти профиль с таким id,
			// то createProfile ничего не сделает, и ты увидишь старые здания.
			while (gameService.getProfile(userId)) {
				userId += 1;
			}

			const profile = buildDefaultProfile(userId, race, title);

			gameService.createProfile(profile);

			data.users.push({ id: userId, login, password, race });
			saveUsers(data);

			return res.json({ success: true, data: profile });
		} catch (e) {
			console.error('register error:', e);
			return res.status(500).json({ success: false, error: 'Register failed' });
		}
	};

	const loginHandler = (req: Request, res: Response): any => {
		try {
			const { login, password } = req.body as any;

			if (!login || !password) {
				return res
					.status(400)
					.json({ success: false, error: 'Missing fields' });
			}

			const data = loadUsers();
			const user = data.users.find(
				(u) => u.login === login && u.password === password
			);

			if (!user) {
				return res
					.status(401)
					.json({ success: false, error: 'Invalid login or password' });
			}

			let profile = gameService.getProfile(user.id);

			if (!profile) {
				// title тут можно хранить/доставать из users.json при желании,
				// пока ставим дефолт.
				profile = buildDefaultProfile(user.id, user.race, 'Поселение');
				gameService.createProfile(profile);
			}

			return res.json({ success: true, data: profile });
		} catch (e) {
			console.error('login error:', e);
			return res.status(500).json({ success: false, error: 'Login failed' });
		}
	};

	const deleteProfile = (req: Request, res: Response): any => {
		try {
			const { login, password } = req.body as any;

			if (!login || !password) {
				return res
					.status(400)
					.json({ success: false, error: 'Missing fields' });
			}

			const data = loadUsers();

			const index = data.users.findIndex(
				(u) => u.login === login && u.password === password
			);
			if (index === -1) {
				return res
					.status(401)
					.json({ success: false, error: 'Invalid login or password' });
			}

			const user = data.users[index];

			gameService.removeProfile(user.id);

			data.users.splice(index, 1);
			saveUsers(data);

			return res.json({ success: true, data: { removed: true } });
		} catch (e) {
			console.error('deleteProfile error:', e);
			return res.status(500).json({ success: false, error: 'Delete failed' });
		}
	};

	return { register, login: loginHandler, deleteProfile };
}

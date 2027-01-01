import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { startInboxSession, revokeInboxSessions } from '../../services/InboxSession';
import { GameService } from '../../services/GameService';
import { CellAssignment, MapService } from '../../services/MapService';
import {
	PlayerRace,
	Possession,
	Teraine,
	TypePossession,
	playerProfile,
} from '../../types/playerProfile.types';
import { getVarsResource } from '../../config/resource/loader';
import { normalizeProfileMissions } from '../../domain/missions';

const USERS_FILE = path.resolve(__dirname, '../../data/users.json');
const PROFILES_FILE = path.resolve(__dirname, '../../data/profiles.json');

interface UserAuthData {
	id: number;
	login: string;
	password: string;
	race: PlayerRace;
}

interface UsersFileSchema {
	users: UserAuthData[];
}

interface ProfilesFileSchema {
	profiles: playerProfile[];
}

interface RegisterBody {
	login: string;
	password: string;
	race: PlayerRace;
	title: string;
}

interface LoginBody {
	login: string;
	password: string;
}

interface DeleteProfileBody {
	login: string;
	password: string;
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

function ensureProfilesFile(): void {
	if (!fs.existsSync(PROFILES_FILE)) {
		const empty: ProfilesFileSchema = { profiles: [] };
		fs.mkdirSync(path.dirname(PROFILES_FILE), { recursive: true });
		fs.writeFileSync(PROFILES_FILE, JSON.stringify(empty, null, 2));
	}
}

function loadProfiles(): ProfilesFileSchema {
	ensureProfilesFile();
	try {
		const parsed = JSON.parse(fs.readFileSync(PROFILES_FILE, 'utf-8'));
		if (!parsed || !Array.isArray(parsed.profiles)) return { profiles: [] };
		return parsed as ProfilesFileSchema;
	} catch {
		return { profiles: [] };
	}
}

function saveProfiles(data: ProfilesFileSchema): void {
	ensureProfilesFile();
	fs.writeFileSync(PROFILES_FILE, JSON.stringify(data, null, 2));
}

function upsertProfile(profile: playerProfile): void {
	const data = loadProfiles();
	const idx = data.profiles.findIndex((p) => p.id === profile.id);
	if (idx === -1) data.profiles.push(profile);
	else data.profiles[idx] = profile;
	saveProfiles(data);
}

function getNextUserId(data: UsersFileSchema): number {
	if (!data.users.length) return 1;
	return Math.max(...data.users.map((u) => u.id)) + 1;
}

function buildDefaultPossession(
	title: string,
	cellData: CellAssignment
): Possession {
	const now = Date.now();
	const { resource } = getVarsResource();
	const terrainEnum =
		Teraine[cellData.terrain as keyof typeof Teraine] || Teraine.Forest;

	return {
		id: 1,
		title: title || 'Поселение',
		active: true,
		type: TypePossession.Ownership,
		numberOfCells: cellData.cellsCount,
		mainBuildingLvl: 1,
		teraine: terrainEnum,
		buildings: [],
		cellKey: cellData.key,
		people: {
			count: resource.basePeople,
			totalCount: resource.basePeople,
			workersOccupied: 0,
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

function normalizeExploredCells(profile: playerProfile): boolean {
	if (!Array.isArray(profile.exploredCells)) {
		profile.exploredCells = [];
		return true;
	}

	const unique = Array.from(
		new Set(
			profile.exploredCells.filter(
				(k): k is string => typeof k === 'string' && k.length > 0
			)
		)
	);

	if (
		unique.length !== profile.exploredCells.length ||
		unique.some((k, i) => k !== profile.exploredCells[i])
	) {
		profile.exploredCells = unique;
		return true;
	}

	return false;
}

function buildDefaultProfile(
	userId: number,
	race: PlayerRace,
	title: string,
	cellData: CellAssignment
): playerProfile {
	return {
		id: userId,
		race,
		rating: 0,
		availableBuildings: [],
		missions: [],
		possessions: [buildDefaultPossession(title, cellData)],
		exploredCells: [],
	};
}

export function createAuthController(gameService: GameService) {
	const mapService = new MapService();

	const register = (req: Request, res: Response): Response => {
		try {
			const body = req.body as Partial<RegisterBody>;
			const login = body.login;
			const password = body.password;
			const race = body.race;
			const title = body.title;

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

			while (gameService.getProfile(userId)) {
				userId += 1;
			}

			const cellData = mapService.assignCell();
			if (!cellData) {
				return res
					.status(500)
					.json({ success: false, error: 'No available cells on map' });
			}

			while (gameService.getProfile(userId)) {
				userId += 1;
			}

			const profile = buildDefaultProfile(userId, race, title, cellData);

			gameService.createProfile(profile);
			upsertProfile(profile);

			data.users.push({
				id: userId,
				login,
				password,
				race,
			});
			saveUsers(data);

			startInboxSession(profile, res);
			const { inboxId: _id, pendingInboxReports: _outbox, exploredAtByCell: _explorationDates, autoResearch: _autoResearch, monsterDiscoveries: _discoveries, ...publicProfile } = profile;
			return res.json({ success: true, data: publicProfile });
		} catch (e) {
			console.error('register error:', e);
			return res.status(500).json({ success: false, error: 'Register failed' });
		}
	};

	const loginHandler = (req: Request, res: Response): Response => {
		try {
			const body = req.body as Partial<LoginBody>;
			const login = body.login;
			const password = body.password;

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
				const profilesDb = loadProfiles();
				const stored = profilesDb.profiles.find((p) => p.id === user.id);

				if (stored) {
					profile = stored;
					gameService.createProfile(profile);
				} else {
					const cellData = mapService.assignCell();
					if (!cellData) {
						return res
							.status(500)
							.json({ success: false, error: 'No available cells on map' });
					}
					profile = buildDefaultProfile(
						user.id,
						user.race,
						'Поселение',
						cellData
					);
					gameService.createProfile(profile);
					upsertProfile(profile);
				}
			}

			if (profile) {
				const activeChanged = normalizePossessionsActive(profile);
				const exploredChanged = normalizeExploredCells(profile);
				const missionsChanged = normalizeProfileMissions(profile);
				const changed = activeChanged || exploredChanged || missionsChanged;
				if (changed) upsertProfile(profile);
			}

			startInboxSession(profile, res);
			const { inboxId: _id, pendingInboxReports: _outbox, exploredAtByCell: _explorationDates, autoResearch: _autoResearch, monsterDiscoveries: _discoveries, ...publicProfile } = profile;
			return res.json({ success: true, data: publicProfile });
		} catch (e) {
			console.error('login error:', e);
			return res.status(500).json({ success: false, error: 'Login failed' });
		}
	};

	const deleteProfile = (req: Request, res: Response): Response => {
		try {
			const body = req.body as Partial<DeleteProfileBody>;
			const login = body.login;
			const password = body.password;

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

			revokeInboxSessions(user.id);
			gameService.removeProfile(user.id);

			// Удаляем профиль из хранилища профилей
			const profilesDb = loadProfiles();
			profilesDb.profiles = profilesDb.profiles.filter((p) => p.id !== user.id);
			saveProfiles(profilesDb);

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


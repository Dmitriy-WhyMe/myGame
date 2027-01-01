// src/storage/profiles.store.ts

import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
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
		const temporary = `${PROFILES_FILE}.${randomUUID()}.tmp`;
		try {
			fs.writeFileSync(temporary, JSON.stringify(data, null, 2), { flag: 'wx' });
			fs.renameSync(temporary, PROFILES_FILE);
		} finally {
			if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
		}
	} catch (error) {
		console.error('[profiles.store] Ошибка записи profiles.json:', error);
	}
}

export function upsertProfile(profile: playerProfile): void {
	upsertProfiles([profile]);
}

/** A single file snapshot, including both sides of a battle when applicable. */
export function upsertProfiles(profiles: readonly playerProfile[]): void {
	const data = loadProfilesSafe();
	for (const profile of profiles) {
		const index = data.profiles.findIndex((p) => p.id === profile.id);
		if (index === -1) data.profiles.push(profile);
		else data.profiles[index] = profile;
	}
	saveProfiles(data);
}

/** Queue reconciliation and event acknowledgments must fail closed on unreadable storage. */
export function loadProfilesStrict(): ProfilesFileSchema {
	const parsed=JSON.parse(fs.readFileSync(PROFILES_FILE,'utf8'));
	if (!parsed||!Array.isArray(parsed.profiles)) throw Error('Invalid profiles storage');
	return {profiles:parsed.profiles as playerProfile[]};
}

export function upsertProfileStrict(profile:playerProfile):void {
	const data=loadProfilesStrict();
	const i=data.profiles.findIndex(p=>p.id===profile.id);
	if (i===-1 || (data.profiles[i].inboxId && data.profiles[i].inboxId!==profile.inboxId)) throw Error('Research profile changed or deleted');
	data.profiles[i]=profile;
	const temporary=`${PROFILES_FILE}.${randomUUID()}.tmp`;
	try {
		fs.writeFileSync(temporary,JSON.stringify(data,null,2),{flag:'wx'});
		fs.renameSync(temporary,PROFILES_FILE);
	} finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
}
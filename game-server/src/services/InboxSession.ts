import fs from 'fs';
import path from 'path';
import { createHash, randomBytes } from 'crypto';
import type { Request, Response, CookieOptions } from 'express';
import type { playerProfile } from '../types/playerProfile.types';
import { mailbox } from './InboxService';

const cookieName = 'mygame_inbox';
const ttl = 7 * 24 * 60 * 60 * 1000;
type Session = { profileId: number; inboxId: string; expires: number };
type Sessions = Record<string, Session>;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
function sessionFile(): string {
	return process.env.INBOX_SESSION_FILE || path.resolve(__dirname, '../../../services/saves/inbox-sessions.json');
}
function readSessions(): Sessions {
	try {
		const data: unknown = JSON.parse(fs.readFileSync(sessionFile(), 'utf8'));
		if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid inbox session store');
		const result: Sessions = {};
		for (const [hash, entry] of Object.entries(data)) {
			if (!/^[a-f0-9]{64}$/.test(hash) || !entry || !Number.isSafeInteger(entry.profileId) ||
				typeof entry.inboxId !== 'string' || !Number.isFinite(entry.expires))
				throw new Error('Invalid inbox session store');
			result[hash] = entry;
		}
		return result;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
		throw error;
	}
}
function saveSessions(sessions: Sessions): void {
	const file = sessionFile();
	fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
	const temporary = file + '.' + randomBytes(8).toString('hex') + '.tmp';
	try {
		fs.writeFileSync(temporary, JSON.stringify(sessions), { flag: 'wx', mode: 0o600 });
		fs.renameSync(temporary, file);
	} finally {
		if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
	}
}
function cookieOptions(): CookieOptions {
	return { path: '/api/inbox', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' };
}
export function startInboxSession(profile: playerProfile, res: Response): void {
	const now = Date.now(), sessions = readSessions();
	for (const [k,v] of Object.entries(sessions)) if (v.expires <= now) delete sessions[k];
	const key = randomBytes(32).toString('hex');
	sessions[digest(key)] = { profileId: profile.id, inboxId: mailbox(profile), expires: now + ttl };
	saveSessions(sessions);
	res.cookie(cookieName, key, { ...cookieOptions(), maxAge: ttl });
}
function token(req: Request): string {
	return (req.headers.cookie ?? '').split(';').map(x => x.trim())
		.find(x => x.startsWith(cookieName + '='))?.slice(cookieName.length + 1) ?? '';
}
export function inboxIdentity(req: Request): Session | undefined {
	const key = token(req);
	if (!/^[a-f0-9]{64}$/.test(key)) return;
	const session = readSessions()[digest(key)];
	if (!session || session.expires <= Date.now()) return;
	return session;
}
export function endInboxSession(req: Request, res: Response): void {
	const key = token(req);
	if (/^[a-f0-9]{64}$/.test(key)) {
		const sessions = readSessions();
		delete sessions[digest(key)];
		saveSessions(sessions);
	}
	res.clearCookie(cookieName, cookieOptions());
}
export function revokeInboxSessions(profileId: number): void {
	const sessions = readSessions();
	for (const [k,v] of Object.entries(sessions)) if (v.profileId === profileId) delete sessions[k];
	saveSessions(sessions);
}

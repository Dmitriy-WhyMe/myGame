export type MonsterServiceHealth = {
	status: 'ok';
	service: 'monster-service';
};

export type MonsterServiceStatus = {
	service: 'monster-service';
	version: string;
	status: 'running';
	mode: 'active';
	features: {
		monster_generation: true;
		monster_respawn: true;
		database: false;
	};
};

export type MonsterMarker = {
	id: number;
	region_key: string;
	cell_key: string;
	level: number;
	spawned_at: number;
};

export type MonsterTroops = {
	porter: number;
	warrior: number;
	horseman: number;
	archer: number;
	flying: number;
};

export type MonsterDetails = MonsterMarker & {
	troops: MonsterTroops;
};

type MonstersResponse = {
	monsters: MonsterMarker[];
};

export type MonsterDeathResponse = {
	success: true;
	respawn_at: number;
	expires_at: number;
};

export type MonsterBattleResultResponse = {
	success: true;
	defeated: boolean;
	troops: MonsterTroops;
};

export type MonsterServiceErrorCode =
	| 'DISABLED'
	| 'HTTP_ERROR'
	| 'INVALID_RESPONSE'
	| 'NETWORK_ERROR'
	| 'TIMEOUT';

export type MonsterServiceResult<T> =
	| { ok: true; data: T }
	| {
			ok: false;
			error: {
				code: MonsterServiceErrorCode;
				message: string;
				status?: number;
			};
		};

type ClientOptions = {
	enabled?: boolean;
	url?: string;
	timeoutMs?: number;
};

const DEFAULT_URL = 'http://127.0.0.1:8081';
const DEFAULT_TIMEOUT_MS = 2000;

export class MonsterServiceClient {
	private readonly enabled: boolean;
	private readonly url: string;
	private readonly timeoutMs: number;

	constructor(options: ClientOptions = {}) {
		this.enabled = options.enabled ?? parseEnabled(process.env.MONSTER_SERVICE_ENABLED);

		if (!this.enabled) {
			this.url = DEFAULT_URL;
			this.timeoutMs = DEFAULT_TIMEOUT_MS;
			return;
		}

		this.url = normalizeUrl(options.url ?? process.env.MONSTER_SERVICE_URL ?? DEFAULT_URL);
		this.timeoutMs =
			options.timeoutMs ?? parseTimeout(process.env.MONSTER_SERVICE_TIMEOUT_MS);
	}

	public isEnabled(): boolean {
		return this.enabled;
	}

	public checkHealth(): Promise<MonsterServiceResult<MonsterServiceHealth>> {
		return this.request('/health', isHealthResponse);
	}

	public getStatus(): Promise<MonsterServiceResult<MonsterServiceStatus>> {
		return this.request('/status', isStatusResponse);
	}

	public async getMonsters(): Promise<MonsterServiceResult<MonsterMarker[]>> {
		const result = await this.request('/monsters', isMonstersResponse);
		return result.ok ? { ok: true, data: result.data.monsters } : result;
	}

	public getMonster(monsterId: number): Promise<MonsterServiceResult<MonsterDetails>> {
		return this.request(`/monsters/${monsterId}`, isMonsterDetails);
	}

	public reportDeath(
		monsterId: number
	): Promise<MonsterServiceResult<MonsterDeathResponse>> {
		return this.request(
			`/monsters/${monsterId}/died`,
			isMonsterDeathResponse,
			{ method: 'POST' }
		);
	}

	public applyBattleResult(
		monsterId: number,
		expectedTroops: MonsterTroops,
		remainingTroops: MonsterTroops
	): Promise<MonsterServiceResult<MonsterBattleResultResponse>> {
		return this.request(
			`/monsters/${monsterId}/battle-result`,
			isMonsterBattleResultResponse,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					expected_troops: expectedTroops,
					remaining_troops: remainingTroops,
				}),
			},
			Math.max(this.timeoutMs, 10000)
		);
	}

	private async request<T>(
		path: string,
		validate: (value: unknown) => value is T,
		init: RequestInit = {},
		timeoutMs = this.timeoutMs
	): Promise<MonsterServiceResult<T>> {
		if (!this.enabled) {
			return {
				ok: false,
				error: {
					code: 'DISABLED',
					message: 'monster-service integration is disabled',
				},
			};
		}

		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), timeoutMs);

		try {
			const response = await fetch(`${this.url}${path}`, {
				...init,
				headers: { accept: 'application/json', ...init.headers },
				signal: controller.signal,
			});

			if (!response.ok) {
				const failure = await response.json().catch(() => null);
				const detail = isRecord(failure) && typeof failure.message === 'string'
					? `: ${failure.message}` : '';
				return {
					ok: false,
					error: {
						code: 'HTTP_ERROR',
						message: `monster-service returned HTTP ${response.status}${detail}`,
						status: response.status,
					},
				};
			}

			let payload: unknown;
			try {
				payload = await response.json();
			} catch {
				return invalidResponse('monster-service returned invalid JSON');
			}

			if (!validate(payload)) {
				return invalidResponse('monster-service returned an unexpected response');
			}

			return { ok: true, data: payload };
		} catch (error) {
			if (error instanceof Error && error.name === 'AbortError') {
				return {
					ok: false,
					error: {
						code: 'TIMEOUT',
						message: `monster-service request timed out after ${timeoutMs} ms`,
					},
				};
			}

			return {
				ok: false,
				error: {
					code: 'NETWORK_ERROR',
					message:
						error instanceof Error
							? `monster-service request failed: ${error.message}`
							: 'monster-service request failed',
				},
			};
		} finally {
			clearTimeout(timeout);
		}
	}
}

function parseEnabled(value: string | undefined): boolean {
	if (value === undefined) return true;
	const normalized = value.trim().toLowerCase();
	if (normalized === 'false') return false;
	if (normalized === 'true') return true;

	throw new Error('MONSTER_SERVICE_ENABLED must be either true or false');
}

function normalizeUrl(value: string): string {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new Error(`MONSTER_SERVICE_URL must be a valid URL, got '${value}'`);
	}

	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new Error('MONSTER_SERVICE_URL must use http or https');
	}

	return url.toString().replace(/\/$/, '');
}

function parseTimeout(value: string | undefined): number {
	if (value === undefined) return DEFAULT_TIMEOUT_MS;

	const timeout = Number(value);
	if (!Number.isInteger(timeout) || timeout <= 0) {
		throw new Error('MONSTER_SERVICE_TIMEOUT_MS must be a positive integer');
	}

	return timeout;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isHealthResponse(value: unknown): value is MonsterServiceHealth {
	return (
		isRecord(value) && value.status === 'ok' && value.service === 'monster-service'
	);
}

function isStatusResponse(value: unknown): value is MonsterServiceStatus {
	if (!isRecord(value) || !isRecord(value.features)) return false;

	return (
		value.service === 'monster-service' &&
		typeof value.version === 'string' &&
		value.status === 'running' &&
		value.mode === 'active' &&
		value.features.monster_generation === true &&
		value.features.monster_respawn === true &&
		value.features.database === false
	);
}

function isMonstersResponse(value: unknown): value is MonstersResponse {
	return (
		isRecord(value) &&
		Array.isArray(value.monsters) &&
		value.monsters.every(isMonsterMarker)
	);
}

function isMonsterMarker(value: unknown): value is MonsterMarker {
	return (
		isRecord(value) &&
		typeof value.id === 'number' &&
		typeof value.region_key === 'string' &&
		typeof value.cell_key === 'string' &&
		typeof value.level === 'number' &&
		typeof value.spawned_at === 'number'
	);
}

function isMonsterDetails(value: unknown): value is MonsterDetails {
	if (!isMonsterMarker(value)) return false;
	const troops = (value as unknown as Record<string, unknown>).troops;
	if (!isRecord(troops)) return false;

	return ['porter', 'warrior', 'horseman', 'archer', 'flying'].every(
		(unitType) => {
			const count = troops[unitType];
			return (
				typeof count === 'number' &&
				Number.isSafeInteger(count) &&
				count >= 0
			);
		}
	);
}

function isMonsterDeathResponse(value: unknown): value is MonsterDeathResponse {
	return (
		isRecord(value) &&
		value.success === true &&
		typeof value.respawn_at === 'number' &&
		typeof value.expires_at === 'number'
	);
}

function isMonsterTroops(value: unknown): value is MonsterTroops {
	return (
		isRecord(value) &&
		['porter', 'warrior', 'horseman', 'archer', 'flying'].every(
			(unitType) => {
				const count = value[unitType];
				return typeof count === 'number' && Number.isSafeInteger(count) && count >= 0;
			}
		)
	);
}

function isMonsterBattleResultResponse(
	value: unknown
): value is MonsterBattleResultResponse {
	return (
		isRecord(value) &&
		value.success === true &&
		typeof value.defeated === 'boolean' &&
		isMonsterTroops(value.troops)
	);
}

function invalidResponse<T>(message: string): MonsterServiceResult<T> {
	return {
		ok: false,
		error: {
			code: 'INVALID_RESPONSE',
			message,
		},
	};
}

export interface BattleUnit {
	type: string;
	count: number;
	hp: number;
	defense: number;
	attack: number;
	wound?: number;
}

export interface BattleResult {
	a: BattleUnit[];
	b: BattleUnit[];
	winner: 'a' | 'b' | 'draw';
	rounds: Array<{
		number: number;
		a: BattleUnit[];
		b: BattleUnit[];
		attackA: number;
		attackB: number;
		lossesA: number[];
		lossesB: number[];
	}>;
	lossesA: number[];
	lossesB: number[];
}

export class BattleServiceClient {
	private readonly url = process.env.BATTLE_SERVICE_URL ?? 'http://127.0.0.1:8082';

	public async simulate(a: BattleUnit[], b: BattleUnit[]): Promise<BattleResult> {
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 5000);
		try {
			const response = await fetch(`${this.url}/simulate`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ a, b }),
				signal: controller.signal,
			});
			if (!response.ok) throw new Error(`battle-service вернул HTTP ${response.status}`);
			const result = await response.json() as BattleResult;
			if (!isValidResult(result, a, b)) throw new Error('Некорректный ответ battle-service');
			return result;
		} finally {
			clearTimeout(timeout);
		}
	}
}

function isValidResult(result: BattleResult, a: BattleUnit[], b: BattleUnit[]): boolean {
	if (!result || !['a', 'b', 'draw'].includes(result.winner) ||
		!Array.isArray(result.rounds) || !Array.isArray(result.a) || !Array.isArray(result.b) ||
		!Array.isArray(result.lossesA) || !Array.isArray(result.lossesB) ||
		result.a.length !== a.length || result.b.length !== b.length ||
		result.lossesA.length !== a.length || result.lossesB.length !== b.length) return false;
	return [[a, result.a, result.lossesA], [b, result.b, result.lossesB]].every(
		([before, after, losses]) => (before as BattleUnit[]).every((unit, index) => {
			const next = (after as BattleUnit[])[index];
			const lost = (losses as number[])[index];
			return next?.type === unit.type && Number.isSafeInteger(next.count) &&
				next.count >= 0 && next.count <= unit.count && lost === unit.count - next.count;
		})
	);
}

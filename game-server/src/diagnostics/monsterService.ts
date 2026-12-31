import { config } from 'dotenv';

import { MonsterServiceClient } from '../services/MonsterServiceClient';

config();

async function diagnoseMonsterService(): Promise<void> {
	const client = new MonsterServiceClient();

	if (!client.isEnabled()) {
		console.log('monster-service integration is disabled; no network requests were made');
		return;
	}

	const health = await client.checkHealth();
	const status = await client.getStatus();

	console.log(JSON.stringify({ health, status }, null, 2));

	if (!health.ok || !status.ok) process.exitCode = 1;
}

diagnoseMonsterService().catch((error: unknown) => {
	console.error(
		error instanceof Error ? error.message : 'monster-service diagnostics failed'
	);
	process.exitCode = 1;
});

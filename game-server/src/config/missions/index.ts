import { MissionsConfig } from './schema';
import { getMissionsConfig } from './loader';

export function missions(): MissionsConfig {
	return getMissionsConfig();
}

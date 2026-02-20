import { ResearchersConfig } from './schema';
import { getResearchersConfig } from './loader';

export function researchers(): ResearchersConfig {
	return getResearchersConfig();
}

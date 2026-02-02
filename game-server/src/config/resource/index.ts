import { getVarsResource } from './loader';
import { VarsResource } from './shema';

export function VarsResourceFN(): VarsResource {
	return getVarsResource();
}

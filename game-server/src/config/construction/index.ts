import { Construction } from './schema';
import { getConstruction } from './loader';

export function construction(): Construction {
	return getConstruction();
}

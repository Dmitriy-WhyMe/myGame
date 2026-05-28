import { ResourceType } from '../types/resources.types';
import { ProfileService } from './ProfileService';
import { ResourceManager } from '../core/ResourceManager';

export class ResourceService {
	constructor(private readonly profiles: ProfileService) {}

	public updateResource(
		profileId: number,
		type: ResourceType,
		amount: number
	): any {
		const ctx = this.profiles.getContext(profileId);

		const success = ctx.resourceManager.updateResource(type, amount);
		if (!success)
			return { success: false, error: 'Не удалось обновить ресурсы' };

		ctx.buildingManager.processQueue();
		this.profiles._internal.persistContext(ctx);

		return {
			success: true,
			resources: ctx.resourceManager.getAllResources(),
			people: ctx.populationManager.getPeople(),
		};
	}

	public getResourceManager(profileId: number): ResourceManager {
		return this.profiles.getResourceManager(profileId);
	}
}

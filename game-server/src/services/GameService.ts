// src/services/GameService.ts
import { ProfileService } from './ProfileService';
import { BuildingService } from './BuildingService';
import { ResourceService } from './ResourceService';
import { playerProfile } from '../types/playerProfile.types';
import { BuildingLocation } from '../types/buildings.types';
import { ResourceType } from '../types/resources.types';
import { BuildingManager } from '../core/BuildingManager';
import { ResourceManager } from '../core/ResourceManager';

export class GameService {
	private readonly profiles = new ProfileService();
	private readonly buildings = new BuildingService(this.profiles);
	private readonly resources = new ResourceService(this.profiles);

	// ====== profiles ======
	public createProfile(profile: playerProfile): void {
		this.profiles.createProfile(profile);
	}

	public getProfile(profileId: number): playerProfile | undefined {
		return this.profiles.getProfile(profileId);
	}

	public removeProfile(profileId: number): void {
		this.profiles.removeProfile(profileId);
	}

	// ====== buildings ======
	public constructBuilding(
		profileId: number,
		buildingId: number,
		location: BuildingLocation,
		cellPosition?: number
	): any {
		return this.buildings.constructBuilding(
			profileId,
			buildingId,
			location,
			cellPosition
		);
	}

	public upgradeBuilding(profileId: number, buildingId: string): any {
		return this.buildings.upgradeBuilding(profileId, buildingId);
	}

	public deleteBuilding(profileId: number, buildingId: string): any {
		return this.buildings.deleteBuilding(profileId, buildingId);
	}

	public completeBuilding(profileId: number, buildingId: string): any {
		return this.buildings.completeBuilding(profileId, buildingId);
	}

	public getBuildingManager(profileId: number): BuildingManager {
		return this.profiles.getBuildingManager(profileId);
	}

	public orderResearchers(
		profileId: number,
		buildingId: string,
		count: number
	): any {
		return this.buildings.orderResearchers(profileId, buildingId, count);
	}

	// ====== resources ======
	public updateResource(
		profileId: number,
		type: ResourceType,
		amount: number
	): any {
		return this.resources.updateResource(profileId, type, amount);
	}

	public getResourceManager(profileId: number): ResourceManager {
		return this.resources.getResourceManager(profileId);
	}

	// ====== state ======
	public getGameState(profileId: number): any {
		return this.profiles.getGameState(profileId);
	}
}

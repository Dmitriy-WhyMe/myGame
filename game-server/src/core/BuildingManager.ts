import { getConstruction } from '../config/construction/loader';
import { extractionBuildings, MunicipalBuildings } from '../data/buildings';
import {
	PlayerBuilding,
	TypeBuilding,
	BuildingLocation,
	Building,
	IConstructionСost,
	MunicipalBuilding,
} from '../types/buildings.types';
import { ResourceType } from '../types/resources.types';

export type CompletedBuildingInfo = {
	id: string;
	buildingTemplateId: number;
	type: TypeBuilding;
	prevLevel: number;
	newLevel: number;
	isNew: boolean;
	location: BuildingLocation;
	cellPosition: number;
};

export class BuildingManager {
	private playerBuildings: PlayerBuilding[] = [];
	private constructionQueue: string[] = [];

	private canStartConstruction?: (cost: IConstructionСost) => boolean;
	private onConstructionStart?: (cost: IConstructionСost) => void;

	constructor(
		initialBuildings?: PlayerBuilding[],
		options?: {
			canStartConstruction?: (cost: IConstructionСost) => boolean;
			onConstructionStart?: (cost: IConstructionСost) => void;
		}
	) {
		this.playerBuildings = initialBuildings || [];
		this.canStartConstruction = options?.canStartConstruction;
		this.onConstructionStart = options?.onConstructionStart;

		this.rebuildQueueFromState();
		this.tryStartConstructions();
	}

	private getConstructionConfig() {
		return getConstruction();
	}

	private rebuildQueueFromState() {
		this.constructionQueue = this.playerBuildings
			.filter((b) => b.isQueued)
			.map((b) => b.id);

		this.recalculateQueuePositions();
	}

	private getActiveConstructionCount(): number {
		return this.playerBuildings.filter((b) => b.isConstructing).length;
	}

	public processQueue(): void {
		this.tryStartConstructions();
	}

	private tryStartConstructions(): void {
		const { baseMaxParallelConstructions, constructionSpeedMultiplier } =
			this.getConstructionConfig();

		let active = this.getActiveConstructionCount();
		let attemptsLeft = this.constructionQueue.length;

		while (
			active < baseMaxParallelConstructions &&
			this.constructionQueue.length > 0 &&
			attemptsLeft > 0
		) {
			const nextId = this.constructionQueue.shift()!;
			attemptsLeft--;

			const building = this.playerBuildings.find((b) => b.id === nextId);
			if (!building) continue;

			const template = this.getBuildingTemplate(building.buildingId);
			if (!template) continue;

			const target = building.targetLevel ?? building.level;
			const levelData =
				(template.levels as any).find((l: any) => l.level === target) ??
				(template.levels as any)[0];

			const cost: IConstructionСost | null =
				(levelData as any)?.сonstructionСost ?? null;

			if (this.canStartConstruction && cost) {
				const ok = this.canStartConstruction(cost);
				if (!ok) {
					building.isQueued = true;
					building.isConstructing = false;
					delete (building as any).constructionEndTime;

					this.constructionQueue.push(nextId);
					continue;
				}
			}

			if (this.onConstructionStart && cost) {
				this.onConstructionStart(cost);
			}

			building.isQueued = false;
			building.isConstructing = true;
			(building as any).constructionEndTime =
				Date.now() +
				(levelData.upgradeTime * 1000) / constructionSpeedMultiplier;

			active++;
		}

		this.recalculateQueuePositions();
	}

	private recalculateQueuePositions(): void {
		this.playerBuildings.forEach((b) => {
			if (b.isQueued) {
				const idx = this.constructionQueue.indexOf(b.id);
				(b as any).queuePosition = idx >= 0 ? idx + 1 : undefined;
			} else {
				(b as any).queuePosition = undefined;
			}
		});
	}

	public enqueueBuilding(
		buildingId: number,
		location: BuildingLocation,
		cellPosition?: number
	): PlayerBuilding | null {
		const buildingTemplate = this.getBuildingTemplate(buildingId);
		if (!buildingTemplate) return null;

		if (cellPosition && this.isCellOccupied(location, cellPosition))
			return null;

		const newBuilding: PlayerBuilding = {
			id: `building_${Date.now()}_${Math.random()}`,
			buildingId,
			level: 1,
			targetLevel: 1,
			isConstructing: false,
			isQueued: false,
			location,
			cellPosition: cellPosition || this.getNextAvailableCell(location),
			type: buildingTemplate.type,
			lastCollected: Date.now(),
			isNew: true,
		};

		this.playerBuildings.push(newBuilding);

		newBuilding.isQueued = true;
		this.constructionQueue.push(newBuilding.id);
		this.tryStartConstructions();

		return newBuilding;
	}

	public completeBuilding(buildingId: string): CompletedBuildingInfo | null {
		const playerBuilding = this.playerBuildings.find(
			(b) => b.id === buildingId
		);
		if (!playerBuilding || !playerBuilding.isConstructing) return null;

		const endTime = (playerBuilding as any).constructionEndTime;
		if (endTime && Date.now() < endTime) {
			return null;
		}

		const prevLevel = playerBuilding.level;
		const wasNew = !!playerBuilding.isNew;

		playerBuilding.isConstructing = false;
		delete (playerBuilding as any).constructionEndTime;

		const template = this.getBuildingTemplate(playerBuilding.buildingId);
		if (template) {
			playerBuilding.type = template.type;

			if (typeof playerBuilding.targetLevel === 'number') {
				playerBuilding.level = Math.min(
					playerBuilding.targetLevel,
					(template as any).maxLevel
				);
			}

			delete playerBuilding.targetLevel;
		}

		playerBuilding.isNew = false;

		this.tryStartConstructions();

		return {
			id: playerBuilding.id,
			buildingTemplateId: playerBuilding.buildingId,
			type: playerBuilding.type,
			prevLevel,
			newLevel: playerBuilding.level,
			isNew: wasNew,
			location: playerBuilding.location,
			cellPosition: playerBuilding.cellPosition,
		};
	}

	public completeAllReadyBuildings(): CompletedBuildingInfo[] {
		const now = Date.now();
		const completed: CompletedBuildingInfo[] = [];

		let changed = true;
		while (changed) {
			changed = false;

			for (const b of this.playerBuildings) {
				const endTime = (b as any).constructionEndTime;
				if (b.isConstructing && endTime && endTime <= now) {
					const info = this.completeBuilding(b.id);
					if (info) {
						completed.push(info);
						changed = true;
					}
				}
			}
		}

		return completed;
	}

	public upgradeBuilding(buildingId: string): boolean {
		const playerBuilding = this.playerBuildings.find(
			(b) => b.id === buildingId
		);
		if (
			!playerBuilding ||
			playerBuilding.isConstructing ||
			playerBuilding.isQueued
		)
			return false;

		const template = this.getBuildingTemplate(playerBuilding.buildingId);
		if (!template || playerBuilding.level >= (template as any).maxLevel)
			return false;

		const nextLevel = playerBuilding.level + 1;
		const nextLevelData = (template.levels as any).find(
			(l: any) => l.level === nextLevel
		);
		if (!nextLevelData) return false;

		playerBuilding.targetLevel = nextLevel;
		playerBuilding.isQueued = true;
		this.constructionQueue.push(playerBuilding.id);
		this.tryStartConstructions();

		return true;
	}

	public getExtractionBuildingsForResource(
		resourceType: ResourceType
	): PlayerBuilding[] {
		return this.playerBuildings.filter((playerBuilding) => {
			if (playerBuilding.isConstructing) return false;
			if (playerBuilding.isQueued) return false;

			const buildingTemplate = this.getBuildingTemplate(
				playerBuilding.buildingId
			) as Building | undefined;

			return (
				buildingTemplate &&
				playerBuilding.type === TypeBuilding.Extraction &&
				(buildingTemplate as any).resource === resourceType
			);
		});
	}

	public calculateProductionForResource(resourceType: ResourceType): number {
		let totalProduction = 0;

		const extractionBuildings =
			this.getExtractionBuildingsForResource(resourceType);

		extractionBuildings.forEach((playerBuilding) => {
			const buildingTemplate = this.getBuildingTemplate(
				playerBuilding.buildingId
			) as Building | undefined;
			if (!buildingTemplate) return;

			const levelData = (buildingTemplate.levels as any).find(
				(l: any) => l.level === playerBuilding.level
			);

			if (levelData && levelData.extractionSpeed) {
				totalProduction += levelData.extractionSpeed;
			}
		});

		return totalProduction;
	}

	public calculateAllProductions(): Record<ResourceType, number> {
		const productions = {} as Record<ResourceType, number>;

		Object.values(ResourceType).forEach((resourceType) => {
			productions[resourceType] =
				this.calculateProductionForResource(resourceType);
		});

		return productions;
	}

	private isCellOccupied(
		location: BuildingLocation,
		cellPosition: number
	): boolean {
		return this.playerBuildings.some(
			(b) => b.location === location && b.cellPosition === cellPosition
		);
	}

	private getNextAvailableCell(location: BuildingLocation): number {
		const occupiedCells = this.playerBuildings
			.filter((b) => b.location === location && b.cellPosition)
			.map((b) => b.cellPosition as number);

		const maxCells = location === BuildingLocation.Main ? 51 : 32;

		for (let i = 1; i <= maxCells; i++) {
			if (!occupiedCells.includes(i)) return i;
		}

		return occupiedCells.length + 1;
	}

	public getBuildingTemplate(
		buildingId: number
	): Building | MunicipalBuilding | undefined {
		return (
			extractionBuildings.find((b) => b.id === buildingId) ||
			MunicipalBuildings.find((b) => b.id === buildingId)
		);
	}

	public getConstructionCost(
		buildingId: number,
		level: number = 1
	): IConstructionСost | null {
		const buildingTemplate = this.getBuildingTemplate(buildingId);
		if (!buildingTemplate) return null;

		const levelData = (buildingTemplate.levels as any).find(
			(l: any) => l.level === level
		);
		return levelData?.сonstructionСost || null;
	}

	public getUpgradeCost(buildingId: string): IConstructionСost | null {
		const playerBuilding = this.playerBuildings.find(
			(b) => b.id === buildingId
		);
		if (!playerBuilding) return null;

		const buildingTemplate = this.getBuildingTemplate(
			playerBuilding.buildingId
		);
		if (!buildingTemplate) return null;

		const nextLevel = playerBuilding.level + 1;
		const nextLevelData = (buildingTemplate.levels as any).find(
			(l: any) => l.level === nextLevel
		);

		return nextLevelData?.сonstructionСost || null;
	}

	public moveBuilding(buildingId: string, newCellPosition: number): boolean {
		const playerBuilding = this.playerBuildings.find(
			(b) => b.id === buildingId
		);

		if (!playerBuilding || playerBuilding.isConstructing) return false;

		if (this.isCellOccupied(playerBuilding.location, newCellPosition))
			return false;

		playerBuilding.cellPosition = newCellPosition;
		return true;
	}

	public getPlayerBuilding(buildingId: string): PlayerBuilding | undefined {
		return this.playerBuildings.find((b) => b.id === buildingId);
	}

	public getPlayerBuildings(): PlayerBuilding[] {
		return [...this.playerBuildings];
	}

	public getBuildingsByLocation(location: BuildingLocation): PlayerBuilding[] {
		return this.playerBuildings.filter((b) => b.location === location);
	}

	public getBuildingAtCell(
		location: BuildingLocation,
		cellPosition: number
	): PlayerBuilding | undefined {
		return this.playerBuildings.find(
			(b) =>
				b.location === location &&
				b.cellPosition === cellPosition &&
				!b.isConstructing
		);
	}

	public getAllBuildingTemplates(): (Building | MunicipalBuilding)[] {
		return [...extractionBuildings, ...MunicipalBuildings];
	}

	public checkBuildingCompletion(buildingId: string): boolean {
		const playerBuilding = this.playerBuildings.find(
			(b) => b.id === buildingId
		);

		const endTime = (playerBuilding as any)?.constructionEndTime;

		if (!playerBuilding || !playerBuilding.isConstructing || !endTime) {
			return false;
		}

		return Date.now() >= endTime;
	}

	public removeBuilding(buildingId: string): boolean {
		const index = this.playerBuildings.findIndex((b) => b.id === buildingId);
		if (index === -1) return false;
		const building = this.playerBuildings[index];
		if (building.isConstructing || building.isQueued) return false;

		this.playerBuildings.splice(index, 1);
		return true;
	}

	private removeFromQueue(buildingId: string): void {
		if (!this.constructionQueue.length) return;
		this.constructionQueue = this.constructionQueue.filter(
			(id) => id !== buildingId
		);
	}

	public cancelBuilding(buildingId: string): { ok: boolean; removed: boolean } {
		const index = this.playerBuildings.findIndex((b) => b.id === buildingId);
		if (index === -1) return { ok: false, removed: false };

		const building = this.playerBuildings[index];

		// снимаем из очереди
		if (building.isQueued) {
			this.removeFromQueue(buildingId);
			building.isQueued = false;
		}

		// останавливаем стройку (если шла)
		if (building.isConstructing) {
			building.isConstructing = false;
			delete (building as any).constructionEndTime;
		}

		// если это улучшение — просто отменяем апгрейд и оставляем здание
		if (!building.isNew) {
			delete building.targetLevel;
			this.recalculateQueuePositions();
			this.tryStartConstructions();
			return { ok: true, removed: false };
		}

		// если это новая постройка — удаляем полностью
		this.playerBuildings.splice(index, 1);

		this.recalculateQueuePositions();
		this.tryStartConstructions();

		return { ok: true, removed: true };
	}

	public getBuildingsByType(type: TypeBuilding): PlayerBuilding[] {
		return this.playerBuildings.filter(
			(building) => building.type === type && !building.isConstructing
		);
	}
}

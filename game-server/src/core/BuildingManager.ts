import { extractionBuildings } from '../data/buildings';
import {
	PlayerBuilding,
	TypeBuilding,
	BuildingLocation,
	Building,
	IConstructionСost,
} from '../types/buildings.types';
import { ResourceType } from '../types/resources.types';

export class BuildingManager {
	private playerBuildings: PlayerBuilding[] = [];

	private constructionQueue: string[] = [];
	private readonly MAX_PARALLEL_CONSTRUCTIONS = 4;

	constructor(initialBuildings?: PlayerBuilding[]) {
		this.playerBuildings = initialBuildings || [];

		// восстановим очередь из состояния (если есть isQueued)
		this.rebuildQueueFromState();
		this.tryStartConstructions();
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

	private tryStartConstructions(): void {
		let active = this.getActiveConstructionCount();

		while (
			active < this.MAX_PARALLEL_CONSTRUCTIONS &&
			this.constructionQueue.length > 0
		) {
			const nextId = this.constructionQueue.shift()!;
			const building = this.playerBuildings.find((b) => b.id === nextId);
			if (!building) continue;

			const template = this.getBuildingTemplate(building.buildingId);
			if (!template) continue;

			// ✅ время берем по targetLevel (а не по текущему level)
			const target = building.targetLevel ?? building.level;
			const levelData =
				template.levels.find((l) => l.level === target) ?? template.levels[0];

			building.isQueued = false;
			building.isConstructing = true;
			building.constructionEndTime = Date.now() + levelData.upgradeTime * 1000;

			active++;
		}

		this.recalculateQueuePositions();
	}

	private recalculateQueuePositions(): void {
		// выставим queuePosition всем queued зданиям (для UI)
		this.playerBuildings.forEach((b) => {
			if (b.isQueued) {
				const idx = this.constructionQueue.indexOf(b.id);
				b.queuePosition = idx >= 0 ? idx + 1 : undefined;
			} else {
				b.queuePosition = undefined;
			}
		});
	}

	// ✅ Новый метод: добавить здание в очередь (или стартовать сразу)
	public enqueueBuilding(
		buildingId: number,
		location: BuildingLocation,
		cellPosition?: number
	): PlayerBuilding | null {
		const buildingTemplate = this.getBuildingTemplate(buildingId);
		if (!buildingTemplate) return null;

		// ✅ FIX: клетка считается занятой даже если там "строится" или "в очереди"
		if (cellPosition && this.isCellOccupied(location, cellPosition))
			return null;

		const newBuilding: PlayerBuilding = {
			id: `building_${Date.now()}_${Math.random()}`,
			buildingId,

			// ✅ после первой постройки уровень должен быть 1
			level: 1,
			targetLevel: 1,

			isConstructing: false,
			isQueued: false,

			location,
			cellPosition: cellPosition || this.getNextAvailableCell(location),
			type: buildingTemplate.type,
			lastCollected: Date.now(),
		};

		this.playerBuildings.push(newBuilding);

		const active = this.getActiveConstructionCount();

		if (active < this.MAX_PARALLEL_CONSTRUCTIONS) {
			// стартуем прямо сейчас по targetLevel=1
			const levelData =
				buildingTemplate.levels.find(
					(l) => l.level === newBuilding.targetLevel
				) ?? buildingTemplate.levels[0];

			newBuilding.isConstructing = true;
			newBuilding.constructionEndTime =
				Date.now() + levelData.upgradeTime * 1000;
		} else {
			// в очередь
			newBuilding.isQueued = true;
			this.constructionQueue.push(newBuilding.id);
			this.recalculateQueuePositions();
		}

		return newBuilding;
	}

	// Завершить строительство/улучшение
	public completeBuilding(buildingId: string): boolean {
		const playerBuilding = this.playerBuildings.find(
			(b) => b.id === buildingId
		);
		if (!playerBuilding || !playerBuilding.isConstructing) return false;

		if (
			playerBuilding.constructionEndTime &&
			Date.now() < playerBuilding.constructionEndTime
		) {
			return false;
		}

		playerBuilding.isConstructing = false;
		delete playerBuilding.constructionEndTime;

		const template = this.getBuildingTemplate(playerBuilding.buildingId);
		if (template) {
			playerBuilding.type = template.type;

			// ✅ применяем целевой уровень, а НЕ делаем level++
			if (typeof playerBuilding.targetLevel === 'number') {
				playerBuilding.level = Math.min(
					playerBuilding.targetLevel,
					template.maxLevel
				);
			}

			// очистим целевой уровень (задача завершена)
			delete playerBuilding.targetLevel;
		}

		// ✅ освободился слот -> стартуем следующих из очереди
		this.tryStartConstructions();

		return true;
	}

	// Завершить ВСЕ здания, у которых время уже вышло
	public completeAllReadyBuildings(): string[] {
		const now = Date.now();
		const completedIds: string[] = [];

		let changed = true;
		while (changed) {
			changed = false;

			for (const b of this.playerBuildings) {
				if (
					b.isConstructing &&
					b.constructionEndTime &&
					b.constructionEndTime <= now
				) {
					const ok = this.completeBuilding(b.id);
					if (ok) {
						completedIds.push(b.id);
						changed = true;
					}
				}
			}
		}

		return completedIds;
	}

	// Улучшить здание: если слоты заняты — ставим upgrade в очередь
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
		if (!template || playerBuilding.level >= template.maxLevel) return false;

		const nextLevel = playerBuilding.level + 1;
		const nextLevelData = template.levels.find((l) => l.level === nextLevel);
		if (!nextLevelData) return false;

		// ✅ фикс: апгрейд повышает до nextLevel
		playerBuilding.targetLevel = nextLevel;

		const active = this.getActiveConstructionCount();
		if (active < this.MAX_PARALLEL_CONSTRUCTIONS) {
			playerBuilding.isConstructing = true;
			playerBuilding.constructionEndTime =
				Date.now() + nextLevelData.upgradeTime * 1000;
		} else {
			playerBuilding.isQueued = true;
			this.constructionQueue.push(playerBuilding.id);
			this.recalculateQueuePositions();
		}

		return true;
	}

	// Получить все добывающие здания для конкретного ресурса
	public getExtractionBuildingsForResource(
		resourceType: ResourceType
	): PlayerBuilding[] {
		return this.playerBuildings.filter((playerBuilding) => {
			if (playerBuilding.isConstructing) return false;
			if (playerBuilding.isQueued) return false;

			const buildingTemplate = this.getBuildingTemplate(
				playerBuilding.buildingId
			);
			return (
				buildingTemplate &&
				playerBuilding.type === TypeBuilding.Extraction &&
				buildingTemplate.resource === resourceType
			);
		});
	}

	// Рассчитать общее производство для ресурса
	public calculateProductionForResource(resourceType: ResourceType): number {
		let totalProduction = 0;

		const extractionBuildings =
			this.getExtractionBuildingsForResource(resourceType);

		extractionBuildings.forEach((playerBuilding) => {
			const buildingTemplate = this.getBuildingTemplate(
				playerBuilding.buildingId
			);
			if (!buildingTemplate) return;

			const levelData = buildingTemplate.levels.find(
				(l) => l.level === playerBuilding.level
			);

			if (levelData && levelData.extractionSpeed) {
				totalProduction += levelData.extractionSpeed;
			}
		});

		return totalProduction;
	}

	// Получить производство всех ресурсов
	public calculateAllProductions(): Record<ResourceType, number> {
		const productions = {} as Record<ResourceType, number>;

		Object.values(ResourceType).forEach((resourceType) => {
			productions[resourceType] =
				this.calculateProductionForResource(resourceType);
		});

		return productions;
	}

	// Старый метод оставлен (если где-то используется), но лучше пользоваться enqueueBuilding
	public addBuilding(
		buildingId: number,
		location: BuildingLocation,
		cellPosition?: number
	): PlayerBuilding | null {
		const buildingTemplate = this.getBuildingTemplate(buildingId);
		if (!buildingTemplate) return null;

		// ✅ FIX: клетка занята даже при строительстве/очереди
		if (cellPosition && this.isCellOccupied(location, cellPosition))
			return null;

		const newBuilding: PlayerBuilding = {
			id: `building_${Date.now()}_${Math.random()}`,
			buildingId,
			level: 1,
			targetLevel: 1,
			isConstructing: true,
			isQueued: false,
			constructionEndTime:
				Date.now() + buildingTemplate.levels[0].upgradeTime * 1000,
			location,
			cellPosition: cellPosition || this.getNextAvailableCell(location),
			type: buildingTemplate.type,
			lastCollected: Date.now(),
		};

		this.playerBuildings.push(newBuilding);
		return newBuilding;
	}

	// ✅ FIX: клетка считается занятой, если там есть любое здание (строится/в очереди/готовое)
	private isCellOccupied(
		location: BuildingLocation,
		cellPosition: number
	): boolean {
		return this.playerBuildings.some(
			(b) => b.location === location && b.cellPosition === cellPosition
		);
	}

	// Получить следующую свободную ячейку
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

	// Получить шаблон здания
	public getBuildingTemplate(buildingId: number): Building | undefined {
		return extractionBuildings.find((b) => b.id === buildingId);
	}

	// Получить стоимость строительства
	public getConstructionCost(
		buildingId: number,
		level: number = 1
	): IConstructionСost | null {
		const buildingTemplate = this.getBuildingTemplate(buildingId);
		if (!buildingTemplate) return null;

		const levelData = buildingTemplate.levels.find((l) => l.level === level);
		return levelData?.сonstructionСost || null;
	}

	// Получить стоимость улучшения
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
		const nextLevelData = buildingTemplate.levels.find(
			(l) => l.level === nextLevel
		);

		return nextLevelData?.сonstructionСost || null;
	}

	// Переместить здание в другую ячейку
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

	// Получить здание по ID
	public getPlayerBuilding(buildingId: string): PlayerBuilding | undefined {
		return this.playerBuildings.find((b) => b.id === buildingId);
	}

	// Получить все здания игрока
	public getPlayerBuildings(): PlayerBuilding[] {
		return [...this.playerBuildings];
	}

	// Получить здания по локации
	public getBuildingsByLocation(location: BuildingLocation): PlayerBuilding[] {
		return this.playerBuildings.filter((b) => b.location === location);
	}

	// Получить здание по локации и ячейке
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

	// Получить все доступные шаблоны зданий
	public getAllBuildingTemplates(): Building[] {
		return [...extractionBuildings];
	}

	// Проверить, готово ли здание к завершению
	public checkBuildingCompletion(buildingId: string): boolean {
		const playerBuilding = this.playerBuildings.find(
			(b) => b.id === buildingId
		);

		if (
			!playerBuilding ||
			!playerBuilding.isConstructing ||
			!playerBuilding.constructionEndTime
		) {
			return false;
		}

		return Date.now() >= playerBuilding.constructionEndTime;
	}

	// Удалить здание (если нужно)
	public removeBuilding(buildingId: string): boolean {
		const index = this.playerBuildings.findIndex((b) => b.id === buildingId);
		if (index === -1) return false;
		const building = this.playerBuildings[index];
		if (building.isConstructing || building.isQueued) return false;
		this.playerBuildings.splice(index, 1);
		return true;
	}

	public getBuildingsByType(type: TypeBuilding): PlayerBuilding[] {
		return this.playerBuildings.filter(
			(building) => building.type === type && !building.isConstructing
		);
	}
}

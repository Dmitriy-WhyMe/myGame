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

	constructor(initialBuildings?: PlayerBuilding[]) {
		this.playerBuildings = initialBuildings || [];
	}

	// Получить все добывающие здания для конкретного ресурса
	public getExtractionBuildingsForResource(
		resourceType: ResourceType
	): PlayerBuilding[] {
		return this.playerBuildings.filter((playerBuilding) => {
			if (playerBuilding.isConstructing) return false;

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

	// Получить производство всех ресурсов (метод который не хватает)
	public calculateAllProductions(): Record<ResourceType, number> {
		const productions = {} as Record<ResourceType, number>;

		Object.values(ResourceType).forEach((resourceType) => {
			productions[resourceType] =
				this.calculateProductionForResource(resourceType);
		});

		return productions;
	}

	// Добавить новое здание с позицией
	public addBuilding(
		buildingId: number,
		location: BuildingLocation,
		cellPosition?: number
	): PlayerBuilding | null {
		const buildingTemplate = this.getBuildingTemplate(buildingId);

		if (!buildingTemplate) {
			return null;
		}

		// Проверяем, свободна ли ячейка для этого типа локации
		if (cellPosition && this.isCellOccupied(location, cellPosition)) {
			return null;
		}

		const newBuilding: PlayerBuilding = {
			id: `building_${Date.now()}_${Math.random()}`,
			buildingId,
			level: 1,
			isConstructing: true,
			constructionEndTime:
				Date.now() + buildingTemplate.levels[0].upgradeTime * 1000,
			location,
			cellPosition: cellPosition || this.getNextAvailableCell(location),
			type: buildingTemplate.type,
		};

		this.playerBuildings.push(newBuilding);
		return newBuilding;
	}

	// Проверить занята ли ячейка
	private isCellOccupied(
		location: BuildingLocation,
		cellPosition: number
	): boolean {
		return this.playerBuildings.some(
			(building) =>
				building.location === location &&
				building.cellPosition === cellPosition &&
				!building.isConstructing // Игнорируем здания в строительстве
		);
	}

	// Получить следующую свободную ячейку
	private getNextAvailableCell(location: BuildingLocation): number {
		const occupiedCells = this.playerBuildings
			.filter((b) => b.location === location && b.cellPosition)
			.map((b) => b.cellPosition as number);

		// Определяем максимальное количество ячеек для локации
		const maxCells = location === BuildingLocation.Main ? 25 : 32;

		// Находим первую свободную ячейку
		for (let i = 1; i <= maxCells; i++) {
			if (!occupiedCells.includes(i)) {
				return i;
			}
		}

		// Если все ячейки заняты, возвращаем следующую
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

	// Улучшить здание
	public upgradeBuilding(buildingId: string): boolean {
		const playerBuilding = this.playerBuildings.find(
			(b) => b.id === buildingId
		);

		if (!playerBuilding || playerBuilding.isConstructing) {
			return false;
		}

		const buildingTemplate = this.getBuildingTemplate(
			playerBuilding.buildingId
		);

		if (
			!buildingTemplate ||
			playerBuilding.level >= buildingTemplate.maxLevel
		) {
			return false;
		}

		const nextLevel = playerBuilding.level + 1;
		const nextLevelData = buildingTemplate.levels.find(
			(l) => l.level === nextLevel
		);

		if (!nextLevelData) {
			return false;
		}

		// Начинаем улучшение
		playerBuilding.isConstructing = true;
		playerBuilding.constructionEndTime =
			Date.now() + nextLevelData.upgradeTime * 1000;

		return true;
	}

	// Завершить строительство/улучшение
	public completeBuilding(buildingId: string): boolean {
		const playerBuilding = this.playerBuildings.find(
			(b) => b.id === buildingId
		);

		if (!playerBuilding || !playerBuilding.isConstructing) {
			return false;
		}

		if (
			playerBuilding.constructionEndTime &&
			Date.now() < playerBuilding.constructionEndTime
		) {
			return false; // Еще не время завершения
		}

		playerBuilding.isConstructing = false;

		// Обновляем тип здания при завершении строительства
		if (playerBuilding.constructionEndTime) {
			const buildingTemplate = this.getBuildingTemplate(
				playerBuilding.buildingId
			);

			if (buildingTemplate) {
				// Убеждаемся, что тип установлен
				playerBuilding.type = buildingTemplate.type;

				const maxLevel = buildingTemplate.maxLevel;
				if (playerBuilding.level < maxLevel) {
					playerBuilding.level++;
				}
			}
		}

		delete playerBuilding.constructionEndTime;
		return true;
	}

	// Переместить здание в другую ячейку
	public moveBuilding(buildingId: string, newCellPosition: number): boolean {
		const playerBuilding = this.playerBuildings.find(
			(b) => b.id === buildingId
		);

		if (!playerBuilding || playerBuilding.isConstructing) {
			return false;
		}

		// Проверяем, свободна ли новая ячейка
		if (this.isCellOccupied(playerBuilding.location, newCellPosition)) {
			return false;
		}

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

		this.playerBuildings.splice(index, 1);
		return true;
	}

	public getBuildingsByType(type: TypeBuilding): PlayerBuilding[] {
		return this.playerBuildings.filter(
			(building) => building.type === type && !building.isConstructing
		);
	}
}

import { getVarsResource } from '../config/resource/loader';
import {
	ExtractionBuilding,
	MunicipalBuilding,
	SpecialBuilding,
	CombatBuilding,
	MainBuilding,
	PlayerBuilding,
	BuildingType,
} from '../types/buildings.types';

export type PeopleState = {
	count: number; // свободные
	totalCount: number; // всего

	workersOccupied: number; // заняты в добыче
	buildersOccupied: number; // ✅ заняты на стройках/улучшениях

	productionPerHour: number;
	maxCapacity: number;
	lastUpdated: number;
};

type BuildingTemplate =
	| ExtractionBuilding
	| MunicipalBuilding
	| SpecialBuilding
	| CombatBuilding
	| MainBuilding;

export class PopulationManager {
	private people: PeopleState;
	private productionInterval: NodeJS.Timeout | null = null;
	private readonly UPDATE_INTERVAL = 1000;
	private lastProductionUpdate = Date.now();

	private mainBuildingCapacityBonus = 0;
	private mainBuildingGrowthBonus = 0;

	constructor(initialPeople?: PeopleState) {
		this.people = initialPeople
			? this.clonePeople(initialPeople)
			: this.initializePeople();
		this.lastProductionUpdate = this.people.lastUpdated || Date.now();
		this.startProductionLoop();
	}

	private clonePeople(people: PeopleState): PeopleState {
		const fallback = this.initializePeople();
		const finiteOr = (value: unknown, fallbackValue: number) => {
			const numeric = Number(value);
			return Number.isFinite(numeric) ? numeric : fallbackValue;
		};

		return {
			count: finiteOr(people.count, fallback.count),
			totalCount: finiteOr(people.totalCount, fallback.totalCount),
			workersOccupied: finiteOr(people.workersOccupied, 0),
			buildersOccupied: finiteOr(people.buildersOccupied, 0),
			productionPerHour: finiteOr(
				people.productionPerHour,
				fallback.productionPerHour
			),
			maxCapacity: finiteOr(people.maxCapacity, fallback.maxCapacity),
			lastUpdated: finiteOr(people.lastUpdated, Date.now()),
		};
	}

	private getVarsResourceConfig() {
		return getVarsResource();
	}

	private initializePeople(): PeopleState {
		const now = Date.now();
		const { resource } = this.getVarsResourceConfig();

		return {
			count: resource.basePeople,
			totalCount: resource.basePeople,

			workersOccupied: 0,
			buildersOccupied: 0, // ✅

			productionPerHour: resource.basePeopleProductionPerHour,
			maxCapacity: resource.basePeopleMaxCapacity,
			lastUpdated: now,
		};
	}

	private startProductionLoop(): void {
		this.productionInterval = setInterval(() => {
			this.updateProduction();
		}, this.UPDATE_INTERVAL);
	}

	private updateProduction(): void {
		const now = Date.now();
		const timePassedSeconds = (now - this.lastProductionUpdate) / 1000;
		if (timePassedSeconds <= 0) return;

		if (this.people.totalCount >= this.people.maxCapacity) {
			this.people.lastUpdated = now;
			this.lastProductionUpdate = now;
			this.recalcFreePeople();
			return;
		}

		const productionPerSecond = this.people.productionPerHour / 3600;
		const produced = productionPerSecond * timePassedSeconds;

		if (produced > 0) {
			this.people.totalCount = Math.min(
				this.people.totalCount + produced,
				this.people.maxCapacity
			);
		}

		this.recalcFreePeople();
		this.people.lastUpdated = now;
		this.lastProductionUpdate = now;
	}

	private recalcFreePeople(): void {
		this.people.count = Math.max(
			0,
			this.people.totalCount -
				this.people.workersOccupied -
				this.people.buildersOccupied
		);
	}

	public getPeople(): PeopleState {
		this.updateProduction();
		return { ...this.people };
	}

	public getFreePeople(): number {
		this.updateProduction();
		return this.people.count;
	}

	public getPeopleCount(): number {
		const now = Date.now();
		const timePassedSeconds = (now - this.lastProductionUpdate) / 1000;

		let predictedTotal = this.people.totalCount;

		if (predictedTotal < this.people.maxCapacity && timePassedSeconds > 0) {
			const productionPerSecond = this.people.productionPerHour / 3600;
			const produced = productionPerSecond * timePassedSeconds;
			predictedTotal = Math.min(
				predictedTotal + produced,
				this.people.maxCapacity
			);
		}

		// ✅ учитывать и добычу, и строителей
		return Math.max(
			0,
			predictedTotal -
				this.people.workersOccupied -
				this.people.buildersOccupied
		);
	}

	// ✅ Builders reserve/release (строители не тратятся, а занимаются)
	public canReserveBuilders(count: number): boolean {
		if (!count || count <= 0) return true;
		return this.getFreePeople() >= count;
	}

	public reserveBuilders(count: number): boolean {
		if (!count || count <= 0) return true;
		this.updateProduction();

		if (this.people.count < count) return false;

		this.people.buildersOccupied += count;
		this.recalcFreePeople();
		return true;
	}

	public releaseBuilders(count: number): void {
		if (!count || count <= 0) return;
		this.updateProduction();

		this.people.buildersOccupied = Math.max(
			0,
			this.people.buildersOccupied - count
		);
		this.recalcFreePeople();
	}

	// ⚠️ Старые методы оставляем (если где-то нужны), но НЕ использовать их для строителей.
	public hasPeopleForConstruction(populationCost?: number): boolean {
		if (!populationCost || populationCost <= 0) return true;
		this.updateProduction();
		return this.people.count >= populationCost;
	}

	public deductPeopleForConstruction(populationCost?: number): boolean {
		if (!populationCost || populationCost <= 0) return true;
		this.updateProduction();
		return this.updatePeople(-populationCost);
	}

	public updatePeople(amount: number): boolean {
		this.updateProduction();
		if (amount === 0) return true;

		if (amount < 0) {
			const need = Math.abs(amount);
			if (this.people.count < need) return false;

			this.people.totalCount -= need;
			this.recalcFreePeople();
			return true;
		}

		if (this.people.totalCount + amount > this.people.maxCapacity) return false;

		this.people.totalCount += amount;
		this.recalcFreePeople();
		return true;
	}

	private calcBonusesFromBuildings(
		playerBuildings: PlayerBuilding[],
		getTemplate: (id: number) => BuildingTemplate | undefined
	): { capacityBonus: number; growthBonus: number } {
		let capacityBonus = 0;
		let growthBonus = 0;

		for (const pb of playerBuildings) {
			// Построено (даже если апгрейд/очередь) — бонусы есть.
			// Новое (ещё строится/в очереди) — бонусов нет.
			if (pb.isNew && (pb.isConstructing || pb.isQueued)) continue;
			if (pb.type !== BuildingType.Municipal) continue;

			const template = getTemplate(pb.buildingId);
			if (!template || template.type !== BuildingType.Municipal) continue;

			const levelData = template.levels.find((l) => l.level === pb.level);
			if (!levelData) continue;

			if (typeof levelData.accommodatesPeople === 'number') {
				capacityBonus += levelData.accommodatesPeople;
			}
			if (typeof levelData.populationGrowth === 'number') {
				growthBonus += levelData.populationGrowth;
			}
		}

		return { capacityBonus, growthBonus };
	}

	private calcWorkersFromBuildings(
		playerBuildings: PlayerBuilding[],
		getTemplate: (id: number) => BuildingTemplate | undefined
	): number {
		let workers = 0;

		for (const pb of playerBuildings) {
			if (pb.isNew && (pb.isConstructing || pb.isQueued)) continue;
			if (pb.type !== BuildingType.Extraction) continue;

			const template = getTemplate(pb.buildingId);
			if (!template || template.type !== BuildingType.Extraction) continue;

			const levelData = template.levels.find((l) => l.level === pb.level);
			if (!levelData) continue;

			if (typeof levelData.numberOfWorkers === 'number') {
				workers += levelData.numberOfWorkers;
			}
		}

		return Math.max(0, workers);
	}

	public syncWithBuildings(
		playerBuildings: PlayerBuilding[],
		getTemplate: (id: number) => BuildingTemplate | undefined
	): void {
		this.updateProduction();

		const { resource } = this.getVarsResourceConfig();
		const { capacityBonus, growthBonus } = this.calcBonusesFromBuildings(
			playerBuildings,
			getTemplate
		);

		this.people.maxCapacity = Math.max(
			0,
			resource.basePeopleMaxCapacity +
				capacityBonus +
				this.mainBuildingCapacityBonus
		);

		this.people.productionPerHour = Math.max(
			0,
			resource.basePeopleProductionPerHour +
				growthBonus +
				this.mainBuildingGrowthBonus
		);

		// ✅ добывающие здания занимают workersOccupied, строители учитываются отдельно (buildersOccupied)
		this.people.workersOccupied = this.calcWorkersFromBuildings(
			playerBuildings,
			getTemplate
		);

		this.recalcFreePeople();
	}

	public setMainBuildingBonuses(
		accommodatesPeople: number,
		populationGrowth: number
	): void {
		this.mainBuildingCapacityBonus = Math.max(0, accommodatesPeople || 0);
		this.mainBuildingGrowthBonus = Math.max(0, populationGrowth || 0);
	}

	public stop(): void {
		if (this.productionInterval) {
			clearInterval(this.productionInterval);
			this.productionInterval = null;
		}
	}
}

import { getVarsResource } from '../config/resource/loader';
import {
	Building,
	MunicipalBuilding,
	IMainBuilding,
	PlayerBuilding,
	TypeBuilding,
} from '../types/buildings.types';

export type PeopleState = {
	count: number;
	totalCount: number;
	workersOccupied: number;

	productionPerHour: number;
	maxCapacity: number;
	lastUpdated: number;
};

export class PopulationManager {
	private people: PeopleState;
	private productionInterval: NodeJS.Timeout | null = null;
	private readonly UPDATE_INTERVAL = 1000;
	private lastProductionUpdate: number = Date.now();

	private mainBuildingCapacityBonus: number = 0;
	private mainBuildingGrowthBonus: number = 0;

	constructor() {
		this.people = this.initializePeople();
		this.startProductionLoop();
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
			this.people.totalCount - this.people.workersOccupied
		);
	}

	public getPeople(): PeopleState {
		this.updateProduction();
		return { ...this.people };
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

		return Math.max(0, predictedTotal - this.people.workersOccupied);
	}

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
		getTemplate: (
			id: number
		) => Building | MunicipalBuilding | IMainBuilding | undefined
	): { capacityBonus: number; growthBonus: number } {
		let capacityBonus = 0;
		let growthBonus = 0;

		for (const pb of playerBuildings) {
			if (pb.isConstructing) continue;
			if (pb.isQueued) continue;
			if (pb.type !== TypeBuilding.Municipal) continue;

			const template = getTemplate(pb.buildingId) as
				| MunicipalBuilding
				| undefined;
			if (!template?.levels?.length) continue;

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
		getTemplate: (
			id: number
		) => Building | MunicipalBuilding | IMainBuilding | undefined
	): number {
		let workers = 0;

		for (const pb of playerBuildings) {
			if (pb.isConstructing) continue;
			if (pb.isQueued) continue;
			if (pb.type !== TypeBuilding.Extraction) continue;

			const template = getTemplate(pb.buildingId) as Building | undefined;
			if (!template?.levels?.length) continue;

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
		getTemplate: (
			id: number
		) => Building | MunicipalBuilding | IMainBuilding | undefined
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

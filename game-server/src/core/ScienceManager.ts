import { DEFAULT_SCIENCE } from '../config/science';
import { ScienceState } from '../types/science.types';

export class ScienceManager {
	private science: ScienceState;
	private productionInterval: NodeJS.Timeout | null = null;
	private readonly UPDATE_INTERVAL = 1000;
	private lastProductionUpdate = Date.now();

	constructor() {
		const now = Date.now();
		this.science = {
			count: DEFAULT_SCIENCE.baseScience,
			productionPerHour: DEFAULT_SCIENCE.baseScienceProductionPerHour,
			maxCapacity: DEFAULT_SCIENCE.baseScienceCapacity,
			lastUpdated: now,
		};
		this.startProductionLoop();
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

		if (this.science.count < this.science.maxCapacity) {
			const productionPerSecond = this.science.productionPerHour / 3600;
			const produced = productionPerSecond * timePassedSeconds;
			this.science.count = Math.min(
				this.science.count + produced,
				this.science.maxCapacity
			);
		}

		this.science.lastUpdated = now;
		this.lastProductionUpdate = now;
	}

	public setProductionRate(buildingsProductionPerHour: number): void {
		this.updateProduction();
		this.science.productionPerHour =
			DEFAULT_SCIENCE.baseScienceProductionPerHour +
			Math.max(0, buildingsProductionPerHour || 0);
	}

	public getScience(): ScienceState {
		this.updateProduction();
		return { ...this.science };
	}

	public stop(): void {
		if (this.productionInterval) {
			clearInterval(this.productionInterval);
			this.productionInterval = null;
		}
	}
}

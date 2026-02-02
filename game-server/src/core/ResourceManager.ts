import { getVarsResource } from '../config/resource/loader';
import { IConstructionСost } from '../types/buildings.types';
import {
	PlayerResources,
	ResourceType,
	Resource,
	ProductionData,
} from '../types/resources.types';

export class ResourceManager {
	private resources: PlayerResources;
	private productionInterval: NodeJS.Timeout | null = null;
	private readonly UPDATE_INTERVAL = 1000;
	private lastProductionUpdate: number = Date.now();

	// capacityAll храним отдельно, а лимиты по ресурсам выводим из него
	private capacityAll: number = 0;

	constructor() {
		this.resources = this.initializeResources();
		this.startProductionLoop();
	}

	private getVarsResourceConfig() {
		return getVarsResource();
	}

	private calcEffectiveCapacityAll(): number {
		const { capacity } = this.getVarsResourceConfig();
		const base = capacity.capacityAll;
		const mult = capacity.capacityAllMultiplier;
		return Math.max(0, base * mult);
	}

	private calcSplitCapacity(capacityAll: number): number {
		// поровну распределяем между 3 ресурсами
		return capacityAll / 3;
	}

	// IMPORTANT: ресурсы НЕ обрезаем НИКОГДА. Только обновляем maxCapacity.
	private applyCapacityAll(capacityAll: number): void {
		this.capacityAll = Math.max(0, capacityAll);

		const perResource = this.calcSplitCapacity(this.capacityAll);

		Object.values(ResourceType).forEach((type) => {
			const res = this.resources[type];
			if (!res) return;

			res.maxCapacity = perResource;
		});
	}

	// Инициализация ресурсов
	private initializeResources(): PlayerResources {
		const now = Date.now();
		const { resource } = this.getVarsResourceConfig();

		const initial: PlayerResources = {
			[ResourceType.Gold]: {
				count: resource.baseGold,
				productionPerHour: resource.baseGoldProductionPerHour,
				maxCapacity: 0,
				lastUpdated: now,
			},
			[ResourceType.Wood]: {
				count: resource.baseWood,
				productionPerHour: resource.baseWoodProductionPerHour,
				maxCapacity: 0,
				lastUpdated: now,
			},
			[ResourceType.Ore]: {
				count: resource.baseOre,
				productionPerHour: resource.baseOreProductionPerHour,
				maxCapacity: 0,
				lastUpdated: now,
			},
		};

		this.resources = initial;

		// применяем лимиты, но НЕ трогаем count
		this.applyCapacityAll(this.calcEffectiveCapacityAll());

		return this.resources;
	}

	// Запуск цикла производства
	private startProductionLoop(): void {
		this.productionInterval = setInterval(() => {
			this.updateProduction();
		}, this.UPDATE_INTERVAL);
	}

	// Обновление производства
	private updateProduction(): void {
		const now = Date.now();
		const timePassedSeconds = (now - this.lastProductionUpdate) / 1000;
		if (timePassedSeconds <= 0) return;

		Object.values(ResourceType).forEach((type) => {
			const resource = this.resources[type];
			if (!resource) return;

			// Если уже выше лимита — НЕ режем и НЕ добавляем производство
			if (resource.count >= resource.maxCapacity) {
				resource.lastUpdated = now;
				return;
			}

			const productionPerSecond = resource.productionPerHour / 3600;
			const produced = productionPerSecond * timePassedSeconds;

			if (produced > 0) {
				resource.count = Math.min(
					resource.count + produced,
					resource.maxCapacity
				);
			}

			resource.lastUpdated = now;
		});

		this.lastProductionUpdate = now;
	}

	public setProductionRates(productions: Record<ResourceType, number>): void {
		const { resource } = this.getVarsResourceConfig();

		Object.values(ResourceType).forEach((type) => {
			const res = this.resources[type];
			if (!res) return;

			let baseProduction = 0;
			let baseMultiplierProductionPerHour = 0;

			switch (type) {
				case ResourceType.Gold:
					baseProduction = resource.baseGoldProductionPerHour;
					baseMultiplierProductionPerHour =
						resource.baseGoldMultiplierProductionPerHour;
					break;
				case ResourceType.Wood:
					baseProduction = resource.baseWoodProductionPerHour;
					baseMultiplierProductionPerHour =
						resource.baseWoodMultiplierProductionPerHour;
					break;
				case ResourceType.Ore:
					baseProduction = resource.baseOreProductionPerHour;
					baseMultiplierProductionPerHour =
						resource.baseOreMultiplierProductionPerHour;
					break;
			}

			const buildingsProduction = productions[type] ?? 0;

			res.productionPerHour =
				(baseProduction + buildingsProduction) *
				baseMultiplierProductionPerHour;
		});
	}

	// Получить все ресурсы
	public getAllResources(): PlayerResources {
		this.updateProduction();
		return { ...this.resources };
	}

	public getResource(type: ResourceType): Resource {
		this.updateProduction();
		return { ...this.resources[type] };
	}

	public getResourceCount(type: ResourceType): number {
		const resource = this.resources[type];
		if (!resource) return 0;

		const now = Date.now();
		const timePassedSeconds = (now - this.lastProductionUpdate) / 1000;

		// Если уже выше лимита — НЕ “занижаем” и НЕ прогнозируем производство
		if (resource.count >= resource.maxCapacity) {
			return resource.count;
		}

		if (timePassedSeconds > 0) {
			const productionPerSecond = resource.productionPerHour / 3600;
			const produced = productionPerSecond * timePassedSeconds;
			return Math.min(resource.count + produced, resource.maxCapacity);
		}

		return resource.count;
	}

	public updateResource(type: ResourceType, amount: number): boolean {
		this.updateProduction();

		const resource = this.resources[type];
		if (!resource) return false;

		const newCount = resource.count + amount;

		// всегда нельзя уйти в минус
		if (newCount < 0) return false;

		// нельзя ДОБАВЛЯТЬ сверх лимита (но если уже сверх лимита — тоже нельзя добавлять)
		if (amount > 0 && newCount > resource.maxCapacity) {
			return false;
		}

		resource.count = newCount;
		return true;
	}

	public hasResourcesForConstruction(costs: IConstructionСost): boolean {
		for (const [resourceType, cost] of Object.entries(costs)) {
			if (!Object.values(ResourceType).includes(resourceType as ResourceType)) {
				continue;
			}

			if (cost && cost > 0) {
				// тут важно: если ресурс выше лимита — мы всё равно можем тратить,
				// поэтому берём именно текущее количество (без "min" по maxCapacity)
				const currentCount =
					this.resources[resourceType as ResourceType]?.count ?? 0;
				if (currentCount < cost) {
					return false;
				}
			}
		}
		return true;
	}

	public deductResourcesForConstruction(costs: IConstructionСost): boolean {
		if (!this.hasResourcesForConstruction(costs)) {
			return false;
		}

		for (const [resourceType, cost] of Object.entries(costs)) {
			if (!Object.values(ResourceType).includes(resourceType as ResourceType)) {
				continue;
			}

			if (cost && cost > 0) {
				this.updateResource(resourceType as ResourceType, -cost);
			}
		}

		return true;
	}

	// Изменить общую вместимость (склады). Ресурсы НЕ трогаем.
	public addCapacityAll(delta: number): void {
		if (!Number.isFinite(delta) || delta === 0) return;

		this.updateProduction();
		this.applyCapacityAll(this.capacityAll + delta);
	}

	public reloadCapacityFromConfig(): void {
		this.updateProduction();
		this.applyCapacityAll(this.calcEffectiveCapacityAll());
	}

	public getCapacityAll(): number {
		return this.capacityAll;
	}

	// оставляем для совместимости, но НЕ обрезаем ресурсы
	public setMaxCapacity(type: ResourceType, capacity: number): void {
		const resource = this.resources[type];
		if (!resource || capacity <= 0) return;
		resource.maxCapacity = capacity;
	}

	public getProductionData(type: ResourceType): ProductionData {
		const resource = this.resources[type];
		if (!resource) {
			return {
				timeSinceLastUpdate: 0,
				producedAmount: 0,
				currentRate: 0,
			};
		}

		const now = Date.now();
		const timeSinceLastUpdate = (now - resource.lastUpdated) / 1000;

		// если уже выше лимита — производим 0 (и не занижаем count)
		if (resource.count >= resource.maxCapacity) {
			return {
				timeSinceLastUpdate,
				producedAmount: 0,
				currentRate: resource.productionPerHour,
			};
		}

		const productionPerSecond = resource.productionPerHour / 3600;

		const producedAmount = Math.max(
			0,
			Math.min(
				productionPerSecond * timeSinceLastUpdate,
				resource.maxCapacity - resource.count
			)
		);

		return {
			timeSinceLastUpdate,
			producedAmount,
			currentRate: resource.productionPerHour,
		};
	}

	public getForecast(type: ResourceType, hours: number): number {
		const resource = this.resources[type];
		if (!resource || hours <= 0) return resource?.count || 0;

		// если уже выше лимита — прогноз не увеличивает
		if (resource.count >= resource.maxCapacity) return resource.count;

		return Math.min(
			resource.count + resource.productionPerHour * hours,
			resource.maxCapacity
		);
	}

	public stop(): void {
		if (this.productionInterval) {
			clearInterval(this.productionInterval);
			this.productionInterval = null;
		}
	}
}

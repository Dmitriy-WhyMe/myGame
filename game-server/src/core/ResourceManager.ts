import { isStorageAllocation, warehouseLimits } from './storageAllocation';
import type { StorageAllocation, ResourceProductionBreakdown } from '../types/resources.types';
import { getVarsResource } from '../config/resource/loader';
import { ConstructionCost } from '../types/buildings.types';
import {
	PlayerResources,
	ResourceType,
	Resource,
	ProductionData,
} from '../types/resources.types';

const RESOURCE_TYPES = new Set<ResourceType>(Object.values(ResourceType));

export class ResourceManager {
	private resources: PlayerResources;
	private productionInterval: NodeJS.Timeout | null = null;
	private readonly UPDATE_INTERVAL = 1000;
	private lastProductionUpdate = Date.now();

	// capacityAll храним отдельно, а лимиты по ресурсам выводим из него
	private capacityAll = 0;

	private storageAllocation: StorageAllocation | null;

	constructor(initialResources?: PlayerResources, allocation?: StorageAllocation) {
		this.storageAllocation = isStorageAllocation(allocation) ? { ...allocation } : null;
		this.resources = initialResources
			? this.cloneResources(initialResources)
			: this.initializeResources();
		this.lastProductionUpdate = this.getLastResourceUpdate();
		this.startProductionLoop();
	}

	private cloneResources(resources: PlayerResources): PlayerResources {
		const fallback = this.initializeResources();
		const now = Date.now();

		for (const type of Object.values(ResourceType)) {
			const source = resources[type];
			if (!source) continue;

			fallback[type] = {
				count: Number(source.count) || 0,
				productionPerHour: Number(source.productionPerHour) || 0,
				maxCapacity: Number(source.maxCapacity) || 0,
				lastUpdated: Number(source.lastUpdated) || now,
			};
		}

		return fallback;
	}

	private getLastResourceUpdate(): number {
		const times = Object.values(ResourceType)
			.map((type) => this.resources[type]?.lastUpdated)
			.filter((time): time is number => typeof time === 'number');

		return times.length > 0 ? Math.max(...times) : Date.now();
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

	// IMPORTANT: ресурсы НЕ обрезаем НИКОГДА. Только обновляем maxCapacity.
	private applyCapacityAll(capacityAll: number): void {
		this.capacityAll = Math.max(0, capacityAll);

		const limits = warehouseLimits(this.capacityAll, this.storageAllocation);

		for (const type of Object.values(ResourceType)) {
			const res = this.resources[type];
			if (!res) continue;
			res.maxCapacity = limits[type];
		}
	}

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

		// применяем лимиты, но НЕ трогаем count
		this.resources = initial;
		this.applyCapacityAll(this.calcEffectiveCapacityAll());

		return this.resources;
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

		for (const type of Object.values(ResourceType)) {
			const res = this.resources[type];
			if (!res) continue;

			// Если уже выше лимита — НЕ режем и НЕ добавляем производство
			if (res.count >= res.maxCapacity) {
				res.lastUpdated = now;
				continue;
			}

			const productionPerSecond = res.productionPerHour / 3600;
			const produced = productionPerSecond * timePassedSeconds;

			if (produced > 0) {
				res.count = Math.min(res.count + produced, res.maxCapacity);
			}

			res.lastUpdated = now;
		}

		this.lastProductionUpdate = now;
	}

	private productionBreakdown: ResourceProductionBreakdown = { gold: [], wood: [], ore: [] };

	public setProductionRates(productions: ResourceProductionBreakdown): void {
		const { resource } = this.getVarsResourceConfig();

		for (const type of Object.values(ResourceType)) {
			const res = this.resources[type];
			if (!res) continue;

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

			const buildings = productions[type];
			const buildingsProduction = buildings.reduce((sum, source) => sum + source.productionPerHour, 0);
			this.productionBreakdown[type] = [
				{ buildingId: null, level: null, title: 'Базовое производство', productionPerHour: baseProduction * baseMultiplierProductionPerHour },
				...buildings.map(source => ({ ...source, productionPerHour: source.productionPerHour * baseMultiplierProductionPerHour })),
			];

			res.productionPerHour =
				(baseProduction + buildingsProduction) *
				baseMultiplierProductionPerHour;
		}
	}

	public getProductionBreakdown(): ResourceProductionBreakdown {
		return this.productionBreakdown;
	}

	public getAllResources(): PlayerResources {
		this.updateProduction();
		return Object.values(ResourceType).reduce((resources, type) => {
			resources[type] = this.toPublicResource(this.resources[type]);
			return resources;
		}, {} as PlayerResources);
	}

	public getResource(type: ResourceType): Resource {
		this.updateProduction();
		return this.toPublicResource(this.resources[type]);
	}

	public getResourceCount(type: ResourceType): number {
		const res = this.resources[type];
		if (!res) return 0;

		const now = Date.now();
		const timePassedSeconds = (now - this.lastProductionUpdate) / 1000;

		// Если уже выше лимита — НЕ “занижаем” и НЕ прогнозируем производство
		if (res.count >= res.maxCapacity) return Math.floor(res.count);

		if (timePassedSeconds > 0) {
			const productionPerSecond = res.productionPerHour / 3600;
			const produced = productionPerSecond * timePassedSeconds;
			return Math.floor(Math.min(res.count + produced, res.maxCapacity));
		}

		return Math.floor(res.count);
	}

	public updateResource(type: ResourceType, amount: number): boolean {
		this.updateProduction();

		const res = this.resources[type];
		if (!res) return false;

		const newCount = res.count + amount;

		// всегда нельзя уйти в минус
		if (newCount < 0) return false;

		// нельзя ДОБАВЛЯТЬ сверх лимита (но если уже сверх лимита — тоже нельзя добавлять)
		if (amount > 0 && newCount > res.maxCapacity) return false;

		res.count = newCount;
		return true;
	}

	// An immediate, synchronous paired debit. Restore the exact previous balance
	// if the second debit fails, even when the starting balance exceeded capacity.
	public spendResourceIf(type: ResourceType, amount: number, pairedDebit: () => boolean): boolean {
		this.updateProduction();
		const resource = this.resources[type];
		if (!resource || !Number.isFinite(amount) || amount < 0 || resource.count < amount) return false;
		const originalCount = resource.count;
		resource.count -= amount;
		let committed = false;
		try {
			committed = pairedDebit();
			return committed;
		} finally {
			if (!committed) resource.count = originalCount;
		}
	}

	public addLoot(type: ResourceType, amount: number): boolean {
		if (!Number.isFinite(amount) || amount < 0) return false;
		this.updateProduction();

		const resource = this.resources[type];
		if (!resource) return false;

		resource.count = Math.floor(resource.count) + Math.floor(amount);
		resource.lastUpdated = Date.now();
		return true;
	}

	private toPublicResource(resource: Resource): Resource {
		return {
			...resource,
			count: Math.floor(resource.count),
		};
	}

	public hasResourcesForConstruction(costs: ConstructionCost): boolean {
		for (const [key, value] of Object.entries(costs)) {
			const type = key as ResourceType;

			// пропускаем не-ресурсные поля (например population)
			if (!RESOURCE_TYPES.has(type)) continue;

			const cost = typeof value === 'number' ? value : 0;
			if (cost <= 0) continue;

			// если ресурс выше лимита — мы всё равно можем тратить,
			// поэтому берём именно текущее количество (без min по maxCapacity)
			const currentCount = this.resources[type]?.count ?? 0;
			if (currentCount < cost) return false;
		}

		return true;
	}

	public deductResourcesForConstruction(costs: ConstructionCost): boolean {
		if (!this.hasResourcesForConstruction(costs)) return false;

		for (const [key, value] of Object.entries(costs)) {
			const type = key as ResourceType;
			if (!RESOURCE_TYPES.has(type)) continue;

			const cost = typeof value === 'number' ? value : 0;
			if (cost <= 0) continue;

			this.updateResource(type, -cost);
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

	// Called synchronously after a durable commit; production was settled immediately before staging.
	public setStorageAllocation(allocation: StorageAllocation): void {
		this.storageAllocation = { ...allocation };
		this.applyCapacityAll(this.capacityAll);
	}

	public getStorageAllocation(): StorageAllocation | null {
		return this.storageAllocation ? { ...this.storageAllocation } : null;
	}

	public getCapacityAll(): number {
		return this.capacityAll;
	}

	// оставляем для совместимости, но НЕ обрезаем ресурсы
	public setMaxCapacity(type: ResourceType, capacity: number): void {
		const res = this.resources[type];
		if (!res || capacity <= 0) return;
		res.maxCapacity = capacity;
	}

	public getProductionData(type: ResourceType): ProductionData {
		const res = this.resources[type];
		if (!res) {
			return { timeSinceLastUpdate: 0, producedAmount: 0, currentRate: 0 };
		}

		const now = Date.now();
		const timeSinceLastUpdate = (now - res.lastUpdated) / 1000;

		// если уже выше лимита — производим 0 (и не занижаем count)
		if (res.count >= res.maxCapacity) {
			return {
				timeSinceLastUpdate,
				producedAmount: 0,
				currentRate: res.productionPerHour,
			};
		}

		const productionPerSecond = res.productionPerHour / 3600;
		const producedAmount = Math.max(
			0,
			Math.min(
				productionPerSecond * timeSinceLastUpdate,
				res.maxCapacity - res.count
			)
		);

		return {
			timeSinceLastUpdate,
			producedAmount,
			currentRate: res.productionPerHour,
		};
	}

	public getForecast(type: ResourceType, hours: number): number {
		const res = this.resources[type];
		if (!res) return 0;
		if (hours <= 0) return res.count;

		// если уже выше лимита — прогноз не увеличивает
		if (res.count >= res.maxCapacity) return res.count;

		return Math.min(res.count + res.productionPerHour * hours, res.maxCapacity);
	}

	public stop(): void {
		if (this.productionInterval) {
			clearInterval(this.productionInterval);
			this.productionInterval = null;
		}
	}
}

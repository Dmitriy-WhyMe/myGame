import {
	ResourceType,
	PlayerResources,
	Resource,
	ProductionData,
} from './types';

export class ResourceManager {
	private resources: PlayerResources;
	private productionInterval: NodeJS.Timeout | null = null;
	private readonly UPDATE_INTERVAL = 1000; // Обновление каждую секунду
	private lastProductionUpdate: number = Date.now();

	constructor(initialResources?: Partial<PlayerResources>) {
		this.resources = this.initializeResources(initialResources);
		this.startProductionLoop();
	}

	// Инициализация ресурсов
	private initializeResources(
		initial?: Partial<PlayerResources>
	): PlayerResources {
		const now = Date.now();

		// Базовая конфигурация для каждого ресурса
		const baseConfigs = {
			[ResourceType.Gold]: {
				count: 500,
				productionPerHour: 1000,
				maxCapacity: 1000,
			},
			[ResourceType.Wood]: {
				count: 1000,
				productionPerHour: 1200,
				maxCapacity: 2000,
			},
			[ResourceType.Ore]: {
				count: 300,
				productionPerHour: 1500,
				maxCapacity: 1500,
			},
		};

		// Создаем ресурсы
		const resources: PlayerResources = {
			[ResourceType.Gold]: {
				count: initial?.gold?.count ?? baseConfigs[ResourceType.Gold].count,
				productionPerHour: baseConfigs[ResourceType.Gold].productionPerHour,
				maxCapacity: baseConfigs[ResourceType.Gold].maxCapacity,
				lastUpdated: now,
			},
			[ResourceType.Wood]: {
				count: initial?.wood?.count ?? baseConfigs[ResourceType.Wood].count,
				productionPerHour: baseConfigs[ResourceType.Wood].productionPerHour,
				maxCapacity: baseConfigs[ResourceType.Wood].maxCapacity,
				lastUpdated: now,
			},
			[ResourceType.Ore]: {
				count: initial?.ore?.count ?? baseConfigs[ResourceType.Ore].count,
				productionPerHour: baseConfigs[ResourceType.Ore].productionPerHour,
				maxCapacity: baseConfigs[ResourceType.Ore].maxCapacity,
				lastUpdated: now,
			},
		};

		return resources;
	}

	// Запуск цикла производства
	private startProductionLoop(): void {
		this.productionInterval = setInterval(() => {
			this.updateProduction();
		}, this.UPDATE_INTERVAL);
	}

	// Обновление производства для всех ресурсов
	private updateProduction(): void {
		const now = Date.now();
		const timePassedSeconds = (now - this.lastProductionUpdate) / 1000;

		if (timePassedSeconds <= 0) return;

		Object.values(ResourceType).forEach((type) => {
			const resource = this.resources[type as ResourceType];
			if (!resource) return;

			// Конвертируем производство в час -> в секунду
			const productionPerSecond = resource.productionPerHour / 3600;

			// Расчет произведенного количества за прошедшее время
			const produced = productionPerSecond * timePassedSeconds;

			// Обновляем количество, но не превышаем максимальную вместимость
			if (produced > 0) {
				resource.count = Math.min(
					resource.count + produced,
					resource.maxCapacity
				);
			}
		});

		// Обновляем время последнего обновления производства
		this.lastProductionUpdate = now;
	}

	// Получить все ресурсы (с обновлением производства)
	public getAllResources(): PlayerResources {
		this.updateProduction(); // Обновляем перед возвратом
		return { ...this.resources };
	}

	// Получить конкретный ресурс
	public getResource(type: ResourceType): Resource {
		this.updateProduction(); // Обновляем перед возвратом
		return { ...this.resources[type] };
	}

	// Получить текущее количество ресурса (быстрый доступ без обновления)
	public getResourceCount(type: ResourceType): number {
		const resource = this.resources[type];
		if (!resource) return 0;

		// Рассчитываем актуальное количество на текущий момент
		const now = Date.now();
		const timePassedSeconds = (now - this.lastProductionUpdate) / 1000;

		if (timePassedSeconds > 0) {
			const productionPerSecond = resource.productionPerHour / 3600;
			const produced = productionPerSecond * timePassedSeconds;
			return Math.min(resource.count + produced, resource.maxCapacity);
		}

		return resource.count;
	}

	// Изменить количество ресурса
	public updateResource(type: ResourceType, amount: number): boolean {
		this.updateProduction(); // Обновляем перед изменением

		const resource = this.resources[type];
		if (!resource) return false;

		const newCount = resource.count + amount;

		if (newCount < 0 || newCount > resource.maxCapacity) {
			return false;
		}

		resource.count = newCount;
		return true;
	}

	// Установить скорость производства (если нужно менять)
	public setProductionRate(type: ResourceType, ratePerHour: number): void {
		const resource = this.resources[type];
		if (resource && ratePerHour > 0) {
			resource.productionPerHour = ratePerHour;
		}
	}

	// Установить максимальную вместимость
	public setMaxCapacity(type: ResourceType, capacity: number): void {
		const resource = this.resources[type];
		if (resource && capacity > 0) {
			resource.maxCapacity = capacity;

			// Если текущее количество больше новой вместимости - уменьшаем
			if (resource.count > capacity) {
				resource.count = capacity;
			}
		}
	}

	// Получить данные о производстве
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

		// Рассчитываем сколько произведет за это время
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

	// Получить прогноз: сколько будет через X часов
	public getForecast(type: ResourceType, hours: number): number {
		const resource = this.resources[type];
		if (!resource || hours <= 0) return resource?.count || 0;

		const productionPerHour = resource.productionPerHour;
		const potentialGain = productionPerHour * hours;

		return Math.min(resource.count + potentialGain, resource.maxCapacity);
	}

	// Собрать все доступные ресурсы (сброс в хранилище)
	public collectAllResources(): PlayerResources {
		return this.getAllResources();
	}

	// Остановить менеджер (для очистки)
	public stop(): void {
		if (this.productionInterval) {
			clearInterval(this.productionInterval);
			this.productionInterval = null;
		}
	}
}

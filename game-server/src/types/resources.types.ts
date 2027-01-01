// Перечень ресурсов в игре
export enum ResourceType {
	Gold = 'gold',
	Wood = 'wood',
	Ore = 'ore',
}

// Простая информация о ресурсе
export interface Resource {
	count: number;
	productionPerHour: number; // Статичная скорость добычи в час
	maxCapacity: number; // Максимальное количество
	lastUpdated: number; // Время последнего обновления
}

// Коллекция всех ресурсов игрока
export interface PlayerResources {
	[ResourceType.Gold]: Resource;
	[ResourceType.Wood]: Resource;
	[ResourceType.Ore]: Resource;
}

// Данные для расчета добычи
export interface ProductionData {
	timeSinceLastUpdate: number; // в секундах
	producedAmount: number; // сколько произведено за это время
	currentRate: number; // текущая скорость (ресурсов/час)
}

/** Per-resource shares in basis points, totalling 10000. */
export type StorageAllocation = Record<ResourceType, number>;

export interface ResourceProductionSource {
	buildingId: string | null;
	title: string;
	level: number | null;
	productionPerHour: number;
}
export type ResourceProductionBreakdown = Record<ResourceType, ResourceProductionSource[]>;

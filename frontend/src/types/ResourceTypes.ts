// Перечень ресурсов в игре
export enum ResourceType {
	Gold = 'gold',
	Wood = 'wood',
	Ore = 'ore',
}

export interface Resource {
	count: number;
	productionPerHour: number;
}

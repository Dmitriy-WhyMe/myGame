interface Building {
	id: number;
	title: string; // Название
	imageUrl: string;
	type: string; // Тип здания
	resource?: 'ore' | 'wood' | 'gold'; // Ресурс
	buildingLocation: ['main', 'township']; // Где можно строить в центре или в посёлке
	level: number; // Текущий уровень
	maxLevel: number; // Максимальный уровень
	levels: Array<{
		level: number; // Уровень
		upgradeTime: number; // Время улучшения/первого строительства для уровня в минутах
		extractionSpeed?: number; //Скорость добычи единиц в час
		numberOfWorkers?: number; // Требуемое количество рабочих
		сonstructionСost?: {
			ore?: number;
			wood?: number;
			gold?: number;
			population: number;
		}; // Цена строительства/улучшения
	}>;
}

export const buildings: Building[] = [
	{
		id: 1,
		title: 'Торговая лавка',
		imageUrl: '',
		type: 'Добывающее',
		resource: 'gold',
		buildingLocation: ['main', 'township'],
		level: 1,
		maxLevel: 5,
		levels: [
			{
				level: 1,
				upgradeTime: 2,
				extractionSpeed: 10,
				numberOfWorkers: 10,
				сonstructionСost: { ore: 300, wood: 600, population: 50 },
			},
			{
				level: 2,
				upgradeTime: 4,
				extractionSpeed: 20,
				numberOfWorkers: 20,
				сonstructionСost: { ore: 600, wood: 1200, population: 100 },
			},
			{
				level: 3,
				upgradeTime: 6,
				extractionSpeed: 30,
				numberOfWorkers: 30,
				сonstructionСost: { ore: 900, wood: 1800, population: 150 },
			},
			{
				level: 4,
				upgradeTime: 8,
				extractionSpeed: 40,
				numberOfWorkers: 30,
				сonstructionСost: { ore: 1200, wood: 2200, population: 200 },
			},
			{
				level: 5,
				upgradeTime: 10,
				extractionSpeed: 50,
				numberOfWorkers: 40,
				сonstructionСost: { ore: 1500, wood: 2600, population: 250 },
			},
		],
	},
	{
		id: 2,
		title: 'Дровосек',
		imageUrl: '',
		type: 'Добывающее',
		resource: 'wood',
		buildingLocation: ['main', 'township'],
		level: 1,
		maxLevel: 5,
		levels: [
			{
				level: 1,
				upgradeTime: 2,
				extractionSpeed: 10,
				numberOfWorkers: 10,
				сonstructionСost: { ore: 300, gold: 600, population: 50 },
			},
			{
				level: 2,
				upgradeTime: 4,
				extractionSpeed: 20,
				numberOfWorkers: 20,
				сonstructionСost: { ore: 600, gold: 800, population: 100 },
			},
			{
				level: 3,
				upgradeTime: 6,
				extractionSpeed: 30,
				numberOfWorkers: 30,
				сonstructionСost: { ore: 900, gold: 1000, population: 150 },
			},
			{
				level: 4,
				upgradeTime: 8,
				extractionSpeed: 40,
				numberOfWorkers: 30,
				сonstructionСost: { ore: 1200, gold: 1400, population: 200 },
			},
			{
				level: 5,
				upgradeTime: 10,
				extractionSpeed: 50,
				numberOfWorkers: 40,
				сonstructionСost: { ore: 1500, gold: 1800, population: 250 },
			},
		],
	},
	{
		id: 3,
		title: 'Рудник',
		imageUrl: '',
		type: 'Добывающее',
		resource: 'ore',
		buildingLocation: ['main', 'township'],
		level: 1,
		maxLevel: 5,
		levels: [
			{
				level: 1,
				upgradeTime: 2,
				extractionSpeed: 10,
				numberOfWorkers: 10,
				сonstructionСost: { wood: 300, gold: 600, population: 50 },
			},
			{
				level: 2,
				upgradeTime: 4,
				extractionSpeed: 20,
				numberOfWorkers: 20,
				сonstructionСost: { wood: 600, gold: 800, population: 100 },
			},
			{
				level: 3,
				upgradeTime: 6,
				extractionSpeed: 30,
				numberOfWorkers: 30,
				сonstructionСost: { wood: 900, gold: 1000, population: 150 },
			},
			{
				level: 4,
				upgradeTime: 8,
				extractionSpeed: 40,
				numberOfWorkers: 30,
				сonstructionСost: { wood: 1200, gold: 1400, population: 200 },
			},
			{
				level: 5,
				upgradeTime: 10,
				extractionSpeed: 50,
				numberOfWorkers: 40,
				сonstructionСost: { wood: 1500, gold: 1800, population: 250 },
			},
		],
	},
];

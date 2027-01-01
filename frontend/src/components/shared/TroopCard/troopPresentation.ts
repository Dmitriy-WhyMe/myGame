// The canonical portraits used by the main troop panel and every other troop view.
export const TROOP_CONFIG = [
  { id: 'porter', title: 'Носильщик', imageUrl: '/assets/units/Носильщик-1-Раса.png', iconUrl: '/assets/units/icons/carrier.webp' },
  { id: 'warrior', title: 'Воин', imageUrl: '/assets/units/Воин-1-Раса.png', iconUrl: '/assets/units/icons/warrior.webp' },
  { id: 'horseman', title: 'Всадник', imageUrl: '/assets/units/Всадник-1-Раса.png', iconUrl: '/assets/units/icons/cavalry.webp' },
  { id: 'archer', title: 'Лучник', imageUrl: '/assets/units/Лучник-1-Раса.png', iconUrl: '/assets/units/icons/archer.webp' },
  { id: 'flying', title: 'Летающий', imageUrl: '/assets/units/Летающий-1-Раса.png', iconUrl: '/assets/units/icons/flying.webp' },
] as const;

export type TroopType = (typeof TROOP_CONFIG)[number]['id'];

const extraTroops = [
  { id: 'mage', title: 'Маг', imageUrl: '/assets/units/Маг-1-Раса.png' },
  { id: 'spy', title: 'Шпион', imageUrl: '/assets/units/Шпион-1-Раса.png' },
  { id: 'explorer', title: 'Исследователь', imageUrl: '/assets/units/Исследователь-1-Раса.png' },
] as const;

export function getTroopPresentation(type: string) {
  return [...TROOP_CONFIG, ...extraTroops].find(troop => troop.id === type);
}

// Keep this cycle aligned with prey() in services/battle-service/src/battle.rs.
const preyByType: Partial<Record<TroopType, TroopType>> = {
  warrior: 'archer',
  horseman: 'warrior',
  flying: 'horseman',
  archer: 'flying',
};

export function getTroopMatchups(type: TroopType) {
  const prey = TROOP_CONFIG.find(troop => troop.id === preyByType[type]);
  const predator = TROOP_CONFIG.find(troop => preyByType[troop.id] === type);
  return prey && predator ? { prey, predator } : undefined;
}

export const TROOP_STATS = [
  { id: 'attack', title: 'Атака', iconUrl: '/assets/units/icons/attack.webp' },
  { id: 'defense', title: 'Защита', iconUrl: '/assets/units/icons/defense.webp' },
  { id: 'health', title: 'Здоровье', iconUrl: '/assets/units/icons/health.webp' },
  { id: 'capacity', title: 'Грузоподъёмность', iconUrl: '/assets/units/icons/capacity.webp' },
] as const;

// The canonical portraits used by the main troop panel and every other troop view.
export const TROOP_CONFIG = [
  { id: 'porter', title: 'Носильщик', imageUrl: '/assets/units/Носильщик-1-Раса.png' },
  { id: 'warrior', title: 'Воин', imageUrl: '/assets/units/Воин-1-Раса.png' },
  { id: 'horseman', title: 'Всадник', imageUrl: '/assets/units/Всадник-1-Раса.png' },
  { id: 'archer', title: 'Лучник', imageUrl: '/assets/units/Лучник-1-Раса.png' },
  { id: 'flying', title: 'Летающий', imageUrl: '/assets/units/Летающий-1-Раса.png' },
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

// Перечень ресурсов в игре
export enum ResourceType {
  Gold = 'gold',
  Wood = 'wood',
  Ore = 'ore',
}

interface Resource {
  count: number;
  productionPerHour: number;
}

export interface Resources {
  [ResourceType.Gold]: Resource;
  [ResourceType.Wood]: Resource;
  [ResourceType.Ore]: Resource;
}

import { ResourceType } from '@/types/ResourceTypes';

const resourceRuMap: Record<ResourceType, string> = {
  [ResourceType.Gold]: 'Золото',
  [ResourceType.Wood]: 'Дерево',
  [ResourceType.Ore]: 'Камень',
};

export const translateResource = (type?: ResourceType): string =>
  type ? resourceRuMap[type] : '';

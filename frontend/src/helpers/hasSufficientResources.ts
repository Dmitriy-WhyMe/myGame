import { Resources } from '@/types/ResourceTypes';
import { IConstructionСost } from '@/types/GlobalTypes';

export const hasSufficientResources = (
  resources: Resources,
  constructionCost: IConstructionСost,
): boolean => {
  return (
    resources.gold.count >= constructionCost.gold &&
    resources.wood.count >= constructionCost.wood &&
    resources.ore.count >= constructionCost.ore
  );
};

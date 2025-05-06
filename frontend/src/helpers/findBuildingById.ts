import { Buildings } from '@/constants/Buildings';

export const findBuildingById = (id: number | undefined) => {
  if (!id) return null;

  // Ищем здание в каждом элементе массива Buildings
  for (const buildingArray of Buildings) {
    const building = buildingArray.array.find((b) => b.id === id);
    if (building) {
      return building;
    }
  }

  return null;
};

// hooks/useQueueActions.ts
import { useQueueConstructionImprovementsStore } from '@/store/stores';
import { useResources } from '@/store/useResourcesStore';

export const useQueueActions = () => {
  const { constructBuilding, completeBuilding } = useResources();
  const { addToQueue, removeFromQueue } = useQueueConstructionImprovementsStore();

  const startConstruction = async (
    buildingId: number,
    location: 'center' | 'township',
    cellNumber: number,
    buildingType: any,
    upgradeTime: number,
  ) => {
    try {
      // 1. Отправляем запрос на бэк
      const result = await constructBuilding(
        buildingId,
        location === 'center' ? 'Main' : 'Township',
        cellNumber,
      );

      if (result.success) {
        // 2. Добавляем в локальную очередь
        const added = addToQueue({
          idBuilding: buildingId,
          cellNumber,
          buildingLocation: location,
          typeBuilding: buildingType,
          upgradeTime,
        });

        if (!added) {
          // Если не удалось добавить в очередь, можно отменить на бэке
          // wsService.send('cancel-construction', { buildingId, cellNumber });
          return { success: false, error: 'Очередь переполнена' };
        }

        return { success: true, data: result.data };
      } else {
        return result;
      }
    } catch (error) {
      console.error('Ошибка начала строительства:', error);
      return { success: false, error: 'Ошибка начала строительства' };
    }
  };

  const cancelConstruction = async (queueItemId: number) => {
    try {
      // 1. Удаляем из локальной очереди
      removeFromQueue(queueItemId);

      // 2. Отправляем запрос на бэк для отмены
      // Можно реализовать позже, когда будет эндпоинт на бэке
      // await wsService.send('cancel-construction', { queueItemId });

      return { success: true };
    } catch (error) {
      console.error('Ошибка отмены строительства:', error);
      return { success: false, error: 'Ошибка отмены строительства' };
    }
  };

  const completeConstruction = async (buildingId: string) => {
    try {
      const result = await completeBuilding(buildingId);

      if (result.success) {
        // Находим и удаляем из очереди
        const queue = useQueueConstructionImprovementsStore.getState().queue;
        const queueItem = queue.find((item) => item.idBuilding.toString() === buildingId);

        if (queueItem) {
          removeFromQueue(queueItem.id);
        }
      }

      return result;
    } catch (error) {
      console.error('Ошибка завершения строительства:', error);
      return { success: false, error: 'Ошибка завершения строительства' };
    }
  };

  return {
    startConstruction,
    cancelConstruction,
    completeConstruction,
  };
};

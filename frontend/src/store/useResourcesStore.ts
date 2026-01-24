import { create } from 'zustand';
import { wsService } from '@/services/wsService';
import { useEffect } from 'react';

interface ResourcesState {
  gold: number;
  wood: number;
  ore: number;

  setResources: (resources: { gold: number; wood: number; ore: number }) => void;
}

const useResourcesStore = create<ResourcesState>((set) => ({
  gold: 0,
  wood: 0,
  ore: 0,

  setResources: ({ gold, wood, ore }) =>
    set({
      gold: gold || 0,
      wood: wood || 0,
      ore: ore || 0,
    }),
}));

// Хук для автоматической синхронизации
export const useResourcesSync = () => {
  const setResources = useResourcesStore((state) => state.setResources);

  useEffect(() => {
    // Подключение при монтировании
    if (wsService.getConnectionState() === 'disconnected') {
      wsService.connect();
    }

    // Обработчик обновления ресурсов
    const handleResourceUpdate = (data: any) => {
      // Поддерживаем разные форматы ответа
      const resources = data?.data?.resources || data?.resources;

      if (resources) {
        setResources({
          gold: resources.gold?.count || resources.gold || 0,
          wood: resources.wood?.count || resources.wood || 0,
          ore: resources.ore?.count || resources.ore || 0,
        });
      }
    };

    // Подписка на сообщения
    const unsubscribeResources = wsService.on('resources-update', handleResourceUpdate);
    const unsubscribeInit = wsService.on('init', handleResourceUpdate);

    // Отправляем запрос на ресурсы при подключении
    const unsubscribeConnection = wsService.onConnectionChange((connected) => {
      if (connected) {
        setTimeout(() => wsService.send('get-resources'), 100);
      }
    });

    // Периодический запрос ресурсов для синхронизации
    const intervalId = setInterval(() => {
      if (wsService.getConnectionState() === 'connected') {
        wsService.send('get-resources');
      }
    }, 30000); // Каждые 30 секунд

    return () => {
      unsubscribeResources();
      unsubscribeInit();
      unsubscribeConnection();
      clearInterval(intervalId);
    };
  }, [setResources]);
};

// Простой хук для использования ресурсов
export const useResources = () => {
  const { gold, wood, ore } = useResourcesStore();

  return {
    // Ресурсы
    gold,
    wood,
    ore,

    // Действия (опционально, можно оставить для других компонентов)
    refreshResources: () => wsService.send('get-resources'),

    addResources: (type: 'wood' | 'gold' | 'ore', amount: number) =>
      wsService.send('update-resource', { type, amount }),
  };
};

// Экспорт по умолчанию
export default useResourcesStore;

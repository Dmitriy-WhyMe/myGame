import { useMemo, useState } from 'react';

import { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { useModalStore } from '@/store/stores';
import useBuildingsStore from '@/store/useBuildingsStore';
import { useResources } from '@/store/useResourcesStore';

import { Button } from '@/components/ui/button/Button';

import styles from './Improvements.module.sass';

import { BuildingLocation, TypeBuilding } from '@/types/GlobalTypes';
import { translateResource } from '@/helpers/translateResource';

interface ImprovementsProps {
  CircularMenuContent: ICircularMenuContent;
}

const Improvements = ({ CircularMenuContent }: ImprovementsProps) => {
  const { closeModal } = useModalStore();

  const { gold, wood, ore, upgradeBuilding } = useResources();

  const buildings = useBuildingsStore((s) => s.buildings);
  const getBuildingFromCatalog = useBuildingsStore((s) => s.getBuildingFromCatalog);
  const getConstructionCost = useBuildingsStore((s) => s.getConstructionCost);

  const [isLoading, setIsLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const catalogBuilding = useMemo(() => {
    return getBuildingFromCatalog(CircularMenuContent.idBuilding);
  }, [getBuildingFromCatalog, CircularMenuContent.idBuilding]);

  const currentLevel = CircularMenuContent.lvlBuilding;
  const nextLevel = currentLevel + 1;

  const cost = useMemo(() => {
    return getConstructionCost(CircularMenuContent.idBuilding, nextLevel);
  }, [getConstructionCost, CircularMenuContent.idBuilding, nextLevel]);

  const hasEnoughResources = useMemo(() => {
    const needGold = typeof cost.gold === 'number' ? cost.gold : 0;
    const needWood = typeof cost.wood === 'number' ? cost.wood : 0;
    const needOre = typeof cost.ore === 'number' ? cost.ore : 0;

    return gold >= needGold && wood >= needWood && ore >= needOre;
  }, [cost, gold, wood, ore]);

  const canUpgradeByLevel = useMemo(() => {
    if (!catalogBuilding) return false;

    const maxFromMenu = CircularMenuContent.maxLevelBuilding;
    if (typeof maxFromMenu === 'number' && nextLevel > maxFromMenu) return false;

    if (
      typeof catalogBuilding.maxLevel === 'number' &&
      nextLevel > catalogBuilding.maxLevel
    ) {
      return false;
    }

    if (!Array.isArray(catalogBuilding.levels)) return false;
    if (!catalogBuilding.levels[nextLevel - 1]) return false;

    return true;
  }, [catalogBuilding, CircularMenuContent.maxLevelBuilding, nextLevel]);

  const resolvePlayerBuildingId = (): string | null => {
    const location: BuildingLocation | undefined = CircularMenuContent.typeCell;
    const cellPosition: number | undefined = CircularMenuContent.numberCell;

    if (!location) return null;
    if (cellPosition == null || cellPosition <= 0) return null;

    const found =
      buildings.find(
        (b) =>
          b.location === location &&
          b.cellPosition === cellPosition &&
          b.buildingId === CircularMenuContent.idBuilding,
      ) ?? null;

    return found?.id ?? null;
  };

  const improvements = async () => {
    setErrorText(null);

    if (!catalogBuilding) {
      setErrorText('Не найдено здание в каталоге');
      return;
    }

    if (!canUpgradeByLevel) {
      setErrorText('Нельзя улучшить: достигнут максимальный уровень');
      return;
    }

    if (!hasEnoughResources) {
      setErrorText('Недостаточно ресурсов для улучшения');
      return;
    }

    const playerBuildingId = resolvePlayerBuildingId();
    if (!playerBuildingId) {
      setErrorText('Не удалось найти построенное здание в этой клетке');
      return;
    }

    try {
      setIsLoading(true);
      const res = await upgradeBuilding(playerBuildingId);

      if (!res.success) {
        setErrorText(res.error ?? 'Ошибка улучшения');
        return;
      }

      closeModal();
    } finally {
      setIsLoading(false);
    }
  };

  const addToQueue = async () => {
    setErrorText(null);

    if (!catalogBuilding) {
      setErrorText('Не найдено здание в каталоге');
      return;
    }

    if (!canUpgradeByLevel) {
      setErrorText('Нельзя улучшить: достигнут максимальный уровень');
      return;
    }

    const playerBuildingId = resolvePlayerBuildingId();
    if (!playerBuildingId) {
      setErrorText('Не удалось найти построенное здание в этой клетке');
      return;
    }

    try {
      setIsLoading(true);
      const res = await upgradeBuilding(playerBuildingId);

      if (!res.success) {
        setErrorText(res.error ?? 'Ошибка улучшения');
        return;
      }

      closeModal();
    } finally {
      setIsLoading(false);
    }
  };

  const title = CircularMenuContent.titleBuilding ?? 'Улучшение';
  const prevLevelData = catalogBuilding?.levels?.[currentLevel - 1];
  const nextLevelData = catalogBuilding?.levels?.[nextLevel - 1];

  return (
    <div className={styles.modal}>
      <h4>{title}</h4>

      {catalogBuilding?.type === TypeBuilding.Extraction && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <span>
              {translateResource(catalogBuilding?.resource) + ' '}
              {prevLevelData?.extractionSpeed + ' в/час'}
            </span>
          </div>

          {canUpgradeByLevel && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <span>
                {translateResource(catalogBuilding?.resource) + ' '}
                {nextLevelData?.extractionSpeed + ' в/час'}
              </span>
            </div>
          )}
        </div>
      )}

      {title === 'Склад' && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <span>{'Вмещает ' + prevLevelData?.capacity}</span>
          </div>

          {canUpgradeByLevel && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <span>{'Вмещает ' + nextLevelData?.capacity}</span>
            </div>
          )}
        </div>
      )}

      {title === 'Жилище' && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <span>{'Вмещает ' + prevLevelData?.accommodatesPeople + ' жителей'}</span>
            <span>{'Прирост жителей ' + prevLevelData?.populationGrowth + ' в/час'}</span>
          </div>

          {canUpgradeByLevel && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <span>{'Вмещает ' + nextLevelData?.accommodatesPeople + ' жителей'}</span>
              <span>
                {'Прирост жителей ' + nextLevelData?.populationGrowth + ' в/час'}
              </span>
            </div>
          )}
        </div>
      )}

      {!canUpgradeByLevel && (
        <p className={styles.error__maxLevel}>
          Нельзя улучшить: Достигнут максимальный уровень
        </p>
      )}

      {catalogBuilding && canUpgradeByLevel && (
        <p className={styles.info}>
          Необходимо для улучшения:
          {(cost.gold ?? 0) > 0 && <span>Золото: {cost.gold}</span>}
          {(cost.wood ?? 0) > 0 && <span>Дерево: {cost.wood}</span>}
          {(cost.ore ?? 0) > 0 && <span>Камень: {cost.ore}</span>}
        </p>
      )}

      {!hasEnoughResources && (
        <p className={styles.warning}>Недостаточно ресурсов для улучшения</p>
      )}
      {errorText && <p className={styles.warning}>{errorText}</p>}

      {canUpgradeByLevel && (
        <div className={styles.btns}>
          <Button type="small" onClick={improvements} disabled={isLoading}>
            Улучшить
          </Button>
          <Button type="small" onClick={addToQueue} disabled={isLoading}>
            В&nbsp;очередь
          </Button>
          <Button type="small" onClick={closeModal} disabled={isLoading}>
            Отмена
          </Button>
        </div>
      )}
    </div>
  );
};

export default Improvements;

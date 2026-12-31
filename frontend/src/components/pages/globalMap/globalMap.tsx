import { useMapStore, Terrain, BigCell, SubCell } from '@/store/useMapStore';
import { useEffect, useRef } from 'react';
import CellWithSettlement from './CellWithSettlement/CellWithSettlement';
import MainLayout from '@/components/layout/MainLayout';
import { useAuthStore, useCircularMenuStore } from '@/store/stores';
import { Compass, LoaderCircle, MapPin, TriangleAlert } from 'lucide-react';
import Tooltip from '@/components/ui/Tooltip/Tooltip';
import { getExplorationLabel, useMapExploration } from './useMapExploration';

import styles from './globalMap.module.sass';

const FALLBACK_BIG_W = 70;
const FALLBACK_BIG_H = 20;
const MINI_CELL_PX = 10;
const MAP_REFRESH_INTERVAL_MS = 10_000;

type XY = { x: number; y: number };

function terrainLabel(terrain: Terrain): string {
  switch (terrain) {
    case 'Forest': return 'Лес';
    case 'Desert': return 'Пустыня';
    case 'Mountains': return 'Горы';
    case 'Dead Land': return 'Мёртвые земли';
    default: return 'Неизвестная местность';
  }
}

function getMenuPosition(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  return {
    top: `${rect.top + window.scrollY - 36}px`,
    left: `${rect.left + window.scrollX - 36}px`,
  };
}

function parseBigCoordsFromCellKey(cellKey: string | undefined): XY | null {
  if (!cellKey) return null;

  const parts = cellKey.split('-');
  if (parts.length < 2) return null;

  const x = Number(parts[0]);
  const y = Number(parts[1]);

  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

const GlobalMap = () => {
  const { map, meta, selected, isLoading, error, fetchMap, setSelected } = useMapStore();
  const profile = useAuthStore((s) => s.profile);
  const openCircularMenu = useCircularMenuStore((s) => s.openCircularMenu);
  const isCircularMenuOpen = useCircularMenuStore((s) => s.isCircularMenuOpen);
  const explorationFeed = useMapExploration(profile?.id);

  const didAutoSelectRef = useRef(false);

  useEffect(() => {
    fetchMap(profile?.id);
    const intervalId = window.setInterval(
      () => fetchMap(profile?.id),
      MAP_REFRESH_INTERVAL_MS,
    );

    return () => window.clearInterval(intervalId);
  }, [fetchMap, profile?.id]);

  useEffect(() => {
    if (didAutoSelectRef.current) return;
    if (
      !profile ||
      !Array.isArray(profile.possessions) ||
      profile.possessions.length === 0
    )
      return;

    const active =
      profile.possessions.find((p) => p.active) ?? profile.possessions[0] ?? null;

    const coords = parseBigCoordsFromCellKey(active?.cellKey);
    if (!coords) return;

    didAutoSelectRef.current = true;
    setSelected({ x: coords.x, y: coords.y });
  }, [profile, setSelected]);

  const selectedCell = useMapStore.getState().getSelectedCell();

  const gridWidth = meta?.bigWidth || FALLBACK_BIG_W;
  const gridHeight = meta?.bigHeight || FALLBACK_BIG_H;

  function terrainClass(t: Terrain) {
    switch (t) {
      case 'Forest':
        return styles.terrainForest;
      case 'Desert':
        return styles.terrainDesert;
      case 'Mountains':
        return styles.terrainMountains;
      case 'Dead Land':
        return styles.terrainDeadLand;
      default:
        return '';
    }
  }

  const hasSettlementsInBigCell = (cell: BigCell | undefined): boolean => {
    if (!cell) return false;
    return cell.subCells.some((sc) => sc.settlements.length > 0);
  };

  const subCellHasSettlements = (sc: SubCell): boolean => sc.settlements.length > 0;

  const getOwnersLabelForBigCell = (cell: BigCell): string => {
    const owners = new Set<string>();
    for (const sc of cell.subCells) {
      for (const s of sc.settlements) owners.add(s.login);
    }
    const list = Array.from(owners);
    if (list.length === 0) return '';
    if (list.length <= 3) return list.join(', ');
    return `${list.slice(0, 3).join(', ')} +${list.length - 3}`;
  };

  if (isLoading) {
    return (
      <MainLayout type="Advanced" page="Map">
        <div className={styles.statePage}>
          <div className={styles.stateCard}>
            <LoaderCircle className={styles.stateSpinner} size={42} aria-hidden="true" />
            <strong>Загрузка карты...</strong>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (error) {
    return (
      <MainLayout type="Advanced" page="Map">
        <div className={styles.statePage}>
          <div className={`${styles.stateCard} ${styles.stateCardError}`}>
            <TriangleAlert size={42} aria-hidden="true" />
            <strong>Не удалось загрузить карту</strong>
            <span>{error}</span>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout type="Advanced" page="Map">
      <div className={styles.mainScreen}>
        <div className={styles.globalMap}>
          <div className={styles.globalMap__Header}>
            <div className={styles.globalMap__Title}>
              <span className={styles.globalMap__TitleIcon}>
                <Compass size={27} aria-hidden="true" />
              </span>
              <div>
                <span>Глобальная карта</span>
                <strong>Сектор {selected.x}:{selected.y}</strong>
              </div>
            </div>

            <div className={styles.globalMap__Legend} aria-label="Типы местности">
              <span><i className={styles.terrainForest} />Лес</span>
              <span><i className={styles.terrainDesert} />Пустыня</span>
              <span><i className={styles.terrainMountains} />Горы</span>
              <span><i className={styles.terrainDeadLand} />Мёртвые земли</span>
            </div>
          </div>

          <div className={styles.globalMap__Grid}>
            {selectedCell ? (
              <div className={styles.globalMap__Grid__Block}>
                {selectedCell.subCells.map((sc) => {
                  const hasS = subCellHasSettlements(sc);
                  const enemySettlement = sc.settlements.find(
                    (settlement) => settlement.profileId !== profile?.id,
                  );
                  const targetMonster = sc.monsters[0];
                  const hasEnemySettlement = Boolean(enemySettlement);

                  const isEmpty = !hasS && sc.monsters.length === 0;
                  const cellTitle = `${terrainLabel(sc.terrain)} [${sc.key}]`;
                  const explorationLabel = isEmpty
                    ? getExplorationLabel(sc.key, explorationFeed, profile?.exploredCells)
                    : undefined;

                  const cellButton = (
                    <button
                      type="button"
                      key={sc.key}
                      onClick={(event) => {
                        openCircularMenu(
                          null,
                          0,
                          0,
                          0,
                          'map',
                          getMenuPosition(event.currentTarget),
                          sc.innerIndex,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          isEmpty,
                          hasEnemySettlement,
                          enemySettlement?.profileId,
                          enemySettlement?.possessionId,
                          enemySettlement?.title ??
                            (targetMonster ? `Логово [${targetMonster.level}]` : undefined),
                          enemySettlement?.login ??
                            (targetMonster ? 'Монстры' : undefined),
                          sc.key,
                          targetMonster?.id,
                        );
                      }}
                      className={`${styles.globalMap__Cell} ${terrainClass(sc.terrain)}`}
                      aria-label={isEmpty ? `${cellTitle}, ${explorationLabel}` : `Клетка ${sc.innerIndex}, ${sc.terrain}`}
                    >
                      <div className={styles.globalMap__Cell__Number}>
                        {sc.innerIndex}
                      </div>

                      <div className={styles.globalMap__Cell__Count}>
                        {typeof sc.cellsCount === 'number'
                          ? `${sc.cellsCount} ячеек`
                          : ''}
                      </div>

                      {(hasS || sc.monsters.length > 0) && <CellWithSettlement sc={sc} />}
                    </button>
                  );

                  if (!isEmpty) return cellButton;

                  return (
                    <Tooltip
                      key={sc.key}
                      anchor="cursor"
                      maxWidth={300}
                      disabled={isCircularMenuOpen}
                      className={styles.emptyCellTooltipTrigger}
                      tooltipClassName={styles.emptyCellTooltip}
                      content={
                        <div className={styles.emptyCellTooltipContent}>
                          <strong>{cellTitle}</strong>
                          <span>{explorationLabel}</span>
                        </div>
                      }
                    >
                      {cellButton}
                    </Tooltip>
                  );
                })}
              </div>
            ) : (
              <div className={styles.globalMap__NoData}>
                Данные для выбранного сектора отсутствуют.
              </div>
            )}
          </div>

          {/* Низ: миникарта */}
          <div className={styles.smallMap}>
            <div className={styles.smallMap__Header}>
              <div className={styles.smallMap__Title}>
                <MapPin size={18} aria-hidden="true" />
                <strong>Карта мира</strong>
                <span>{gridWidth}×{gridHeight}</span>
              </div>
              <div className={styles.smallMap__Hint}>
                <span><i className={styles.smallMap__SelectedMark} />Выбранный сектор</span>
                <span><i className={styles.smallMap__CityMark} />Есть города</span>
              </div>
            </div>

            <div className={styles.smallMap__Viewport}>
              <div
                className={styles.smallMap__Grid}
                style={{
                  width: gridWidth * MINI_CELL_PX,
                  height: gridHeight * MINI_CELL_PX,
                  gridTemplateColumns: `repeat(${gridWidth}, ${MINI_CELL_PX}px)`,
                  gridTemplateRows: `repeat(${gridHeight}, ${MINI_CELL_PX}px)`,
                }}
              >
                {map.map((cell) => {
                  const isSelected = cell.x === selected.x && cell.y === selected.y;
                  const hasS = hasSettlementsInBigCell(cell);
                  const ownersLabel = hasS ? getOwnersLabelForBigCell(cell) : '';

                  return (
                    <button
                      type="button"
                      key={cell.key}
                      onClick={() => setSelected({ x: cell.x, y: cell.y })}
                      title={
                        hasS
                          ? `Клетка ${cell.x}-${cell.y} • города: ${ownersLabel}`
                          : `Клетка ${cell.x}-${cell.y}`
                      }
                      aria-label={`Сектор ${cell.x}:${cell.y}${hasS ? `, города: ${ownersLabel}` : ''}`}
                      className={`${styles.smallMap__Cell} ${
                        isSelected ? styles.smallMap__CellSelected : ''
                      } ${hasS ? styles.smallMap__CellWithCity : ''}`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default GlobalMap;

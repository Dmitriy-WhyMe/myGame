import { useMapStore, Terrain, BigCell, SubCell } from '@/store/useMapStore';
import { useEffect, useRef } from 'react';
import CellWithSettlement from './CellWithSettlement/CellWithSettlement';
import MainLayout from '@/components/layout/MainLayout';
import { useAuthStore, useCircularMenuStore } from '@/store/stores';

import styles from './globalMap.module.sass';

const FALLBACK_BIG_W = 70;
const FALLBACK_BIG_H = 20;
const MINI_CELL_PX = 10;

type XY = { x: number; y: number };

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

  console.log(profile);

  const didAutoSelectRef = useRef(false);

  useEffect(() => {
    fetchMap(profile?.id);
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

  function terrainColor(t: Terrain) {
    switch (t) {
      case 'Forest':
        return '#4caf50';
      case 'Desert':
        return '#f4d35e';
      case 'Mountains':
        return '#9e9e9e';
      case 'Dead Land':
        return '#6d4c41';
      default:
        return '#ffffff';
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
    return <div style={{ padding: 20, fontFamily: 'sans-serif' }}>Загрузка карты...</div>;
  }

  if (error) {
    return (
      <div style={{ padding: 20, fontFamily: 'sans-serif', color: 'red' }}>
        Ошибка: {error}
      </div>
    );
  }

  return (
    <MainLayout type="Advanced" page="Map">
      <div className={styles.mainScreen}>
        <div className={styles.globalMap}>
          <div className={styles.globalMap__Header}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>
              Выбрана клетка: X={selected.x}, Y={selected.y}
            </div>
          </div>

          <div
            style={{
              minHeight: 0,
              background: 'rgba(0,0,0,0.02)',
            }}
            className={styles.globalMap__Grid}
          >
            {selectedCell ? (
              <div className={styles.globalMap__Grid__Block}>
                {selectedCell.subCells.map((sc) => {
                  const hasS = subCellHasSettlements(sc);
                  const enemySettlement = sc.settlements.find(
                    (settlement) => settlement.profileId !== profile?.id,
                  );
                  const hasEnemySettlement = Boolean(enemySettlement);

                  return (
                    <div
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
                          !hasS,
                          hasEnemySettlement,
                          enemySettlement?.profileId,
                          enemySettlement?.possessionId,
                          enemySettlement?.title,
                          enemySettlement?.login,
                          sc.key,
                        );
                      }}
                      style={{
                        background: terrainColor(sc.terrain),
                        cursor: 'pointer',
                      }}
                      className={styles.globalMap__Cell}
                    >
                      <div className={styles.globalMap__Cell__Number}>
                        {sc.innerIndex}
                      </div>

                      <div className={styles.globalMap__Cell__Count}>
                        {typeof sc.cellsCount === 'number'
                          ? `${sc.cellsCount} ячеек`
                          : ''}
                      </div>

                      {hasS && <CellWithSettlement sc={sc} />}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ padding: 20 }}>Данные для выбранной клетки отсутствуют.</div>
            )}
          </div>

          {/* Низ: миникарта */}
          <div className={styles.smallMap}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div style={{ fontWeight: 700 }}>
                Главная карта ({gridWidth}×{gridHeight})
              </div>
              <div style={{ fontSize: 12, opacity: 0.75 }}>
                Синий контур = выбранная. Жёлтая рамка = есть города. Наведи курсор —
                увидишь логины.
              </div>
            </div>

            <div
              style={{
                marginTop: 10,
                width: gridWidth * MINI_CELL_PX,
                height: gridHeight * MINI_CELL_PX,
                display: 'grid',
                gridTemplateColumns: `repeat(${gridWidth}, ${MINI_CELL_PX}px)`,
                gridTemplateRows: `repeat(${gridHeight}, ${MINI_CELL_PX}px)`,
                gap: 0,
                imageRendering: 'pixelated',
                userSelect: 'none',
              }}
            >
              {map.map((cell) => {
                const isSelected = cell.x === selected.x && cell.y === selected.y;
                const hasS = hasSettlementsInBigCell(cell);
                const ownersLabel = hasS ? getOwnersLabelForBigCell(cell) : '';

                return (
                  <div
                    key={cell.key}
                    onClick={() => setSelected({ x: cell.x, y: cell.y })}
                    title={
                      hasS
                        ? `Клетка ${cell.x}-${cell.y} • города: ${ownersLabel}`
                        : `Клетка ${cell.x}-${cell.y}`
                    }
                    style={{
                      width: MINI_CELL_PX,
                      height: MINI_CELL_PX,
                      background: 'rgba(255,255,255,0.1)',
                      boxSizing: 'border-box',
                      cursor: 'pointer',
                      border: isSelected
                        ? '2px solid #1976d2'
                        : hasS
                          ? '1px solid #f57f17'
                          : '1px solid rgba(0,0,0,0.15)',
                      boxShadow: hasS
                        ? 'inset 0 0 0 1px rgba(255,255,255,0.35)'
                        : undefined,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default GlobalMap;

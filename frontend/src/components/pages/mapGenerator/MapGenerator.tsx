import React, { useMemo, useState } from 'react';

type Terrain = 'Forest' | 'Desert' | 'Mountains' | 'Dead Land';

type SubCell = {
  key: string; // "X-Y-i" (1-based)
  bigX: number; // 1..BIG_W
  bigY: number; // 1..BIG_H
  innerIndex: number; // 1..63
  terrain: Terrain;
  cellsCount: number;
};

type BigCell = {
  key: string; // "X-Y" (1-based)
  x: number; // 1..BIG_W
  y: number; // 1..BIG_H
  subCells: SubCell[]; // 63 (9x7)
};

const BIG_W = 70;
const BIG_H = 20;

const SUB_COUNT = 63; // 9*7
const SUB_COLS = 9;
const SUB_ROWS = 7;

const MINI_CELL_PX = 10;

const MAX_PLAYERS_IN_CELL = 8;

const TERRAINS: Terrain[] = ['Forest', 'Desert', 'Mountains', 'Dead Land'];

function randInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickTerrain(): Terrain {
  return TERRAINS[randInt(0, TERRAINS.length - 1)];
}

function shuffle<T>(arr: T[]) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function idxToRC(idx0: number) {
  const r = Math.floor(idx0 / SUB_COLS); // 0..SUB_ROWS-1
  const c = idx0 % SUB_COLS; // 0..SUB_COLS-1
  return { r, c };
}

function areTouchingKingMove(aIdx0: number, bIdx0: number) {
  const a = idxToRC(aIdx0);
  const b = idxToRC(bIdx0);
  return Math.abs(a.r - b.r) <= 1 && Math.abs(a.c - b.c) <= 1;
}

/**
 * Выбирает ровно need индексов (0-based) на сетке 9x7 так, чтобы
 * ни один из выбранных не соприкасался с другим по горизонтали/вертикали/диагонали
 * (Chebyshev distance >= 2).
 */
function pickNonTouchingIndices(need: number): number[] {
  if (need <= 0) return [];

  const MAX_TRIES = 500;

  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const candidates = shuffle(Array.from({ length: SUB_COUNT }, (_, i) => i));
    const chosen: number[] = [];

    for (const idx0 of candidates) {
      let ok = true;
      for (const ch of chosen) {
        if (areTouchingKingMove(idx0, ch)) {
          ok = false;
          break;
        }
      }
      if (ok) chosen.push(idx0);
      if (chosen.length === need) return chosen;
    }
  }

  // Фолбэк: раскладка "через клетку"
  const pattern: number[] = [];
  for (let r = 0; r < SUB_ROWS; r++) {
    for (let c = 0; c < SUB_COLS; c++) {
      if (r % 2 === 0 && c % 2 === 0) pattern.push(r * SUB_COLS + c);
    }
  }
  const extraCandidates = Array.from({ length: SUB_COUNT }, (_, i) => i);
  for (const idx0 of extraCandidates) {
    if (pattern.length >= need) break;
    if (pattern.includes(idx0)) continue;
    if (pattern.every((p) => !areTouchingKingMove(p, idx0))) pattern.push(idx0);
  }

  return pattern.slice(0, need);
}

/* -------------------- НОВОЕ: кластерная генерация террайнов -------------------- */

function inBounds(r: number, c: number) {
  return r >= 0 && r < SUB_ROWS && c >= 0 && c < SUB_COLS;
}

function rcToIdx0(r: number, c: number) {
  return r * SUB_COLS + c;
}

// 4-соседство (только горизонталь/вертикаль)
function neighbors4(idx0: number) {
  const { r, c } = idxToRC(idx0);
  const res: number[] = [];
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(nr, nc)) res.push(rcToIdx0(nr, nc));
  }
  return res;
}

/**
 * Генерирует террайны "пятнами": несколько сидов получают случайный террайн,
 * затем незаполненные клетки копируют террайн у случайного соседа (4-соседство),
 * из-за чего одинаковые террайны соприкасаются по горизонтали/вертикали.
 *
 * seedCount:
 * - меньше -> крупнее пятна
 * - больше -> мельче пятна
 */
function generateClusteredTerrains(seedCount = 16): Terrain[] {
  const terrains = Array<Terrain | undefined>(SUB_COUNT).fill(undefined);

  // Сиды (уникальные клетки)
  const all = shuffle(Array.from({ length: SUB_COUNT }, (_, i) => i));
  const seeds = all.slice(0, Math.min(seedCount, SUB_COUNT));

  for (const s of seeds) terrains[s] = pickTerrain();

  // фронтир: незаполненные соседи уже заполненных клеток
  const frontier: number[] = [];
  const inFrontier = new Set<number>();

  function pushFrontier(i: number) {
    if (!inFrontier.has(i)) {
      frontier.push(i);
      inFrontier.add(i);
    }
  }

  for (let i = 0; i < SUB_COUNT; i++) {
    if (!terrains[i]) continue;
    for (const nb of neighbors4(i)) {
      if (!terrains[nb]) pushFrontier(nb);
    }
  }

  // Рост "пятен"
  while (frontier.length) {
    // берём случайный элемент фронтира (быстро удаляем swap-pop)
    const takeIdx = randInt(0, frontier.length - 1);
    const cell = frontier[takeIdx];
    frontier[takeIdx] = frontier[frontier.length - 1];
    frontier.pop();
    inFrontier.delete(cell);

    if (terrains[cell]) continue;

    const filledNeighbors = neighbors4(cell).filter((n) => terrains[n]);
    if (filledNeighbors.length) {
      // копируем террайн у случайного заполненного соседа -> слипание
      const from = filledNeighbors[randInt(0, filledNeighbors.length - 1)];
      terrains[cell] = terrains[from]!;
    } else {
      // крайне редкий случай (островок) — стартуем новый террайн
      terrains[cell] = pickTerrain();
    }

    // добавляем новых соседей во фронтир
    for (const n of neighbors4(cell)) {
      if (!terrains[n]) pushFrontier(n);
    }
  }

  return terrains.map((t) => t ?? pickTerrain());
}

/* ----------------------------------------------------------------------------- */

/**
 * Требование:
 * - в каждой большой клетке РОВНО 8 под-клеток должны иметь cellsCount > 38
 * - остальные 55 под-клеток должны иметь cellsCount <= 38
 * - под-клетки с cellsCount > 38 НЕ ДОЛЖНЫ соприкасаться друг с другом
 *   (между ними минимум 1 клетка по горизонтали, вертикали и диагонали)
 */
function generateSubCells(bigX: number, bigY: number): SubCell[] {
  // ✅ Террайны генерим "пятнами", чтобы одинаковые соприкасались (4-соседство)
  // Можешь поиграться: 6 (крупно), 10 (средне), 14+ (мельче)
  const terrainGrid = generateClusteredTerrains(10);

  // 1) создаём базовые под-клетки так, чтобы по умолчанию они не могли превысить 38
  const subCells: SubCell[] = Array.from({ length: SUB_COUNT }, (_, idx0) => {
    const innerIndex = idx0 + 1; // 1..63
    return {
      key: `${bigX}-${bigY}-${innerIndex}`,
      bigX,
      bigY,
      innerIndex,
      terrain: terrainGrid[idx0],
      cellsCount: randInt(22, 38), // <= 38 гарантированно
    };
  });

  // 2) выбираем ровно 8 индексов, которые НЕ соприкасаются (king move)
  const forced = pickNonTouchingIndices(MAX_PLAYERS_IN_CELL);

  for (const i of forced) {
    subCells[i] = { ...subCells[i], cellsCount: randInt(39, 43) };
  }

  return subCells;
}

function generateMap(): BigCell[] {
  const map: BigCell[] = [];
  for (let y0 = 0; y0 < BIG_H; y0++) {
    for (let x0 = 0; x0 < BIG_W; x0++) {
      const x = x0 + 1;
      const y = y0 + 1;

      map.push({
        key: `${x}-${y}`,
        x,
        y,
        subCells: generateSubCells(x, y),
      });
    }
  }
  return map;
}

// x,y тут 1-based
function getIndex(x: number, y: number) {
  return (y - 1) * BIG_W + (x - 1);
}

function downloadJson(filename: string, data: unknown) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();

  URL.revokeObjectURL(url);
}

const MapGenerator: React.FC = () => {
  // стартовая генерация через useMemo
  const initialMap = useMemo(() => generateMap(), []);
  const [map, setMap] = useState<BigCell[]>(initialMap);

  const [selected, setSelected] = useState<{ x: number; y: number }>({ x: 1, y: 1 });
  const selectedCell = map[getIndex(selected.x, selected.y)];

  const onRegenerate = () => {
    const next = generateMap();
    setMap(next);
    setSelected({ x: 1, y: 1 });
  };

  const onSaveJson = () => {
    const payload = {
      meta: {
        bigWidth: BIG_W,
        bigHeight: BIG_H,
        subCols: SUB_COLS,
        subRows: SUB_ROWS,
        generatedAt: new Date().toISOString(),
      },
      map,
    };

    downloadJson(`map_${BIG_W}x${BIG_H}.json`, payload);
  };

  // небольшая проверка: сколько >38 в выбранной клетке
  const hotCount = selectedCell.subCells.reduce(
    (acc, sc) => acc + (sc.cellsCount > 38 ? 1 : 0),
    0,
  );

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

  return (
    <div
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 12,
        boxSizing: 'border-box',
        fontFamily:
          'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, "Helvetica Neue", Arial',
      }}
    >
      {/* Панель кнопок */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          onClick={onRegenerate}
          style={{
            padding: '8px 12px',
            borderRadius: 10,
            border: '1px solid rgba(0,0,0,0.2)',
            background: 'white',
            cursor: 'pointer',
            fontWeight: 700,
          }}
        >
          Перегенерировать
        </button>

        <button
          onClick={onSaveJson}
          style={{
            padding: '8px 12px',
            borderRadius: 10,
            border: '1px solid rgba(0,0,0,0.2)',
            background: 'white',
            cursor: 'pointer',
            fontWeight: 700,
          }}
        >
          Сохранить вариант в JSON
        </button>
      </div>

      {/* Главный экран: выбранная клетка и её 63 под-клетки */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div
          style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}
        >
          <div style={{ fontSize: 18, fontWeight: 700 }}>
            Выбрана клетка: X={selected.x}, Y={selected.y}
          </div>
          <div style={{ fontSize: 12, opacity: 0.75 }}>
            Координаты под-клетки: <b>X-Y-i</b> (пример: 10-10-10)
          </div>
          <div style={{ fontSize: 12, opacity: 0.75 }}>
            В выбранной клетке &gt;38: <b>{hotCount}</b> (должно быть 8)
          </div>
        </div>

        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflow: 'auto',
            background: 'rgba(0,0,0,0.02)',
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${SUB_COLS}, minmax(100px, 1fr))`,
              alignItems: 'stretch',
            }}
          >
            {selectedCell.subCells.map((sc) => (
              <div
                key={sc.key}
                style={{
                  padding: 4,
                  background: terrainColor(sc.terrain),
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 16 }}>
                  {sc.bigX}-{sc.bigY}-{sc.innerIndex}
                </div>
                <div style={{ fontSize: 13 }}>
                  Террайн: <b>{sc.terrain}</b>
                </div>
                <div style={{ fontSize: 13 }}>
                  Кол-во ячеек: <b>{sc.cellsCount}</b>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Нижний прямоугольник: главная карта 70x20 */}
      <div
        style={{
          border: '1px solid rgba(0,0,0,0.2)',
          borderRadius: 12,
          padding: 10,
          background: 'rgba(0,0,0,0.03)',
          margin: 'auto',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ fontWeight: 700 }}>Главная карта (70×20)</div>
        </div>

        <div
          style={{
            marginTop: 10,
            width: BIG_W * MINI_CELL_PX,
            height: BIG_H * MINI_CELL_PX,
            display: 'grid',
            gridTemplateColumns: `repeat(${BIG_W}, ${MINI_CELL_PX}px)`,
            gridTemplateRows: `repeat(${BIG_H}, ${MINI_CELL_PX}px)`,
            gap: 0,
            imageRendering: 'pixelated',
            userSelect: 'none',
          }}
        >
          {map.map((cell) => {
            const isSelected = cell.x === selected.x && cell.y === selected.y;

            return (
              <div
                key={cell.key}
                onClick={() => setSelected({ x: cell.x, y: cell.y })}
                title={`Клетка ${cell.x}-${cell.y}`}
                style={{
                  width: MINI_CELL_PX,
                  height: MINI_CELL_PX,
                  border: isSelected ? '2px solid #1976d2' : '1px solid rgba(0,0,0,0.15)',
                  boxSizing: 'border-box',
                  cursor: 'pointer',
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default MapGenerator;

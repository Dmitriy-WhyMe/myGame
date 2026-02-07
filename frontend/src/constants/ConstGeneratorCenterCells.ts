export type Axial = { q: number; r: number };

export const isSameAxial = (a: Axial, b: Axial) => a.q === b.q && a.r === b.r;

export const CENTRAL_BUILDING_AXIALS: Axial[] = [
  { q: 1, r: 2 }, // между 15 и 19
  { q: 0, r: 3 }, // между 13 и 1 (клетка 2)
  { q: 1, r: 3 }, // между 13 и 1 (клетка 3)
  { q: 0, r: 4 }, // между 9 и 2 (клетка 4)
];

export const isCentralBuildingAxial = (pos: Axial) =>
  CENTRAL_BUILDING_AXIALS.some((a) => isSameAxial(a, pos));

/**
 * Absolute axial coordinates (q,r) for each cellNumber.
 * Add the rest of the cells (23..51/54) later.
 */
export const CELL_AXIAL: Record<number, Axial> = {
  // Your 1..22 mapping converted to axial
  1: { q: 2, r: 3 },
  2: { q: 1, r: 4 },
  3: { q: 2, r: 5 },
  4: { q: 1, r: 5 },
  5: { q: -2, r: 6 },
  6: { q: -3, r: 7 },
  7: { q: -3, r: 6 },
  8: { q: 0, r: 5 },
  9: { q: -1, r: 4 },
  10: { q: -1, r: 5 },
  11: { q: -2, r: 5 },
  12: { q: -2, r: 4 },
  13: { q: -1, r: 3 },
  14: { q: -1, r: 2 },
  15: { q: 0, r: 2 },
  16: { q: 0, r: 1 },
  17: { q: 0, r: 0 },
  18: { q: 1, r: 1 },
  19: { q: 2, r: 2 },
  20: { q: 3, r: 2 },
  21: { q: 3, r: 3 },
  22: { q: 2, r: 4 },
  23: { q: 3, r: 5 },
  24: { q: 4, r: 6 },
  25: { q: 3, r: 6 },
  26: { q: 1, r: 7 },
  27: { q: 2, r: 8 },
  28: { q: 1, r: 8 },
  29: { q: -4, r: 7 },
  30: { q: -4, r: 6 },
  31: { q: -5, r: 6 },
  32: { q: -6, r: 6 },
  33: { q: -3, r: 5 },
  34: { q: -3, r: 4 },
  35: { q: -2, r: 3 },

  36: { q: -2, r: 2 },
  37: { q: -3, r: 1 },
  38: { q: -2, r: 1 },
  39: { q: -1, r: 1 },
  40: { q: -1, r: 0 },
  41: { q: -1, r: -1 },
  42: { q: 0, r: -1 },
  43: { q: 1, r: 0 },

  44: { q: 2, r: 1 },
  45: { q: 3, r: 1 },
  46: { q: 4, r: 1 },
  47: { q: 4, r: 2 },
  48: { q: 4, r: 3 },
  49: { q: 3, r: 4 },
  50: { q: 4, r: 5 },
  51: { q: 5, r: 6 },

  // TODO: add 23..51/54
};

export const axialKey = (q: number, r: number) => `${q},${r}`;

export const AXIAL_TO_CELL: Record<string, number> = Object.fromEntries(
  Object.entries(CELL_AXIAL).map(([num, a]) => [axialKey(a.q, a.r), Number(num)]),
);

export function oddrToAxial(row: number, col: number): Axial {
  const q = col - Math.floor((row - (row & 1)) / 2);
  const r = row;
  return { q, r };
}

export const cellCountsAll: { [key: number]: number } = {
  1: 22,
  2: 29,
  3: 35,
  4: 40,
  5: 51,
};

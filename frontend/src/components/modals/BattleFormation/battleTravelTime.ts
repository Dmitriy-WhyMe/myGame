/**
 * Preview only: mirrors GameService.getCellDistance/startBattleMission and
 * domain/missions.ts. Backend decides authoritative arrival/return when sent.
 * Current Battle default is 0.5 (missions.overrides.json is empty); callers
 * may pass an authoritative multiplier if the server exposes it in future.
 */
const SUB_COLS = 9;
const SUB_ROWS = 7;
const MAP_WIDTH = 70;
const MAP_HEIGHT = 20;
const SECONDS_PER_CELL = 60;
const DEFAULT_BATTLE_MULTIPLIER = 0.5;

const SPEEDS = {
  slow: 0.25,
  normal: 0.5,
  fast: 0.75,
  veryFast: 1,
} as const;

export interface BattleTravelTime {
  outboundSeconds: number;
  returnSeconds: number;
  totalSeconds: number;
  arrivalAt: number;
  returnAt: number;
}

function absoluteCell(cellKey: string | undefined): { x: number; y: number } | null {
  if (!cellKey || !/^\d+-\d+-\d+$/.test(cellKey)) return null;
  const [bigX, bigY, inner] = cellKey.split('-').map(Number);
  if (!Number.isSafeInteger(bigX) || !Number.isSafeInteger(bigY) || !Number.isSafeInteger(inner) ||
      bigX < 1 || bigX > MAP_WIDTH || bigY < 1 || bigY > MAP_HEIGHT ||
      inner < 1 || inner > SUB_COLS * SUB_ROWS) return null;
  return {
    x: (bigX - 1) * SUB_COLS + (inner - 1) % SUB_COLS,
    y: (bigY - 1) * SUB_ROWS + Math.floor((inner - 1) / SUB_COLS),
  };
}

export function getBattleTravelTime(
  fromCellKey: string | undefined,
  targetCellKey: string | undefined,
  speedMode?: string,
  nowMs = Date.now(),
  targetMultiplier = DEFAULT_BATTLE_MULTIPLIER,
): BattleTravelTime | null {
  const from = absoluteCell(fromCellKey);
  const target = absoluteCell(targetCellKey);
  if (!from || !target || !Number.isFinite(nowMs) ||
      !Number.isFinite(targetMultiplier) || targetMultiplier <= 0) return null;

  const speed = speedMode && Object.prototype.hasOwnProperty.call(SPEEDS, speedMode)
    ? SPEEDS[speedMode as keyof typeof SPEEDS]
    : SPEEDS.fast;
  const distance = Math.max(1, Math.abs(from.x - target.x) + Math.abs(from.y - target.y));
  const outboundSeconds = Math.round(Math.max(60, distance * SECONDS_PER_CELL) / speed * targetMultiplier);
  const returnSeconds = outboundSeconds;
  const totalSeconds = outboundSeconds + returnSeconds;
  const arrivalAt = nowMs + outboundSeconds * 1000;
  const returnAt = nowMs + totalSeconds * 1000;
  if (!Number.isSafeInteger(totalSeconds) || !Number.isFinite(new Date(arrivalAt).getTime()) ||
      !Number.isFinite(new Date(returnAt).getTime())) return null;
  return { outboundSeconds, returnSeconds, totalSeconds, arrivalAt, returnAt };
}

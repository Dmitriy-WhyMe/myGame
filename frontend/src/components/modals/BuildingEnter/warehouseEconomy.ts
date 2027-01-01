export const resources = ['gold', 'wood', 'ore'] as const;
export type Resource = typeof resources[number];
export type Allocation = Record<Resource, number>;
export const totalPoints = 10000;
// For null (legacy) the real limits are exactly equal; these editable percentages are rounded to 0.01%.
export const thirds: Allocation = { gold: 3334, wood: 3333, ore: 3333 };
type Stock = { count: number; productionPerHour: number; maxCapacity: number };
type People = Stock & { totalCount: number; workersOccupied: number; buildersOccupied: number };
export type ProductionRow = { buildingId: string | null; title: string; level: number | null; productionPerHour: number };
export type ProductionBreakdown = Record<Resource, ProductionRow[]>;
export interface Economy {
  profileId: number; possessionId: number; timestamp: number; warehouseCapacity: number;
  storageAllocation: Allocation | null; resources: Record<Resource, Stock>; people: People;
  resourceProductionBreakdown?: ProductionBreakdown;
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nonnegative = (v: unknown) => finite(v) && v >= 0;
const stock = (v: unknown) => isObj(v) && nonnegative(v.count) && finite(v.productionPerHour) && nonnegative(v.maxCapacity);
export function validAllocation(v: unknown): v is Allocation {
  return isObj(v) && resources.every(k => nonnegative(v[k]) && Number.isSafeInteger(v[k])) &&
    resources.reduce((s,k) => s + Number(v[k]), 0) === totalPoints;
}
export function readEconomy(v: unknown, profileId: number, possessionId: number): Economy | null {
  if (!isObj(v) || v.profileId !== profileId || v.possessionId !== possessionId || !nonnegative(v.timestamp)
    || !nonnegative(v.warehouseCapacity) || !(v.storageAllocation === null || validAllocation(v.storageAllocation))) return null;
  const r = v.resources, p = v.people;
  if (!isObj(r) || !resources.every(k => stock(r[k])) || !isObj(p) || !stock(p) ||
    ![p.totalCount,p.workersOccupied,p.buildersOccupied].every(nonnegative)) return null;
  const breakdown=v.resourceProductionBreakdown;
  const validRow=(row:unknown)=>isObj(row) && typeof row.title==='string' && finite(row.productionPerHour)
    && ((row.buildingId===null && row.level===null) || (typeof row.buildingId==='string' &&
      typeof row.level==='number' && Number.isSafeInteger(row.level) && row.level>0));
  const checked=isObj(breakdown) && resources.every(k=>Array.isArray(breakdown[k]) && (breakdown[k] as unknown[]).every(validRow));
  return {...v,resourceProductionBreakdown:checked?breakdown:undefined} as unknown as Economy;
}
export function setShare(shares: Allocation, key: Resource, value: number): Allocation {
  const [a,b] = resources.filter(k => k !== key);
  const rest = totalPoints - value, previous = shares[a] + shares[b];
  const first = Math.round(previous ? rest * shares[a] / previous : rest / 2);
  return { ...shares, [key]: value, [a]: first, [b]: rest - first };
}
export function previewLimits(total: number, allocation: Allocation): Allocation {
  const size = Math.floor(total);
  const raw = resources.map(k => size * allocation[k] / totalPoints);
  const limits = raw.map(Math.floor);
  const order = resources.map((_,i)=>i).sort((a,b)=>(raw[b]-limits[b])-(raw[a]-limits[a]) || a-b);
  const remainder = size - limits.reduce((sum,n)=>sum+n,0);
  order.slice(0,remainder).forEach(i => {limits[i]++;});
  return { gold: limits[0], wood: limits[1], ore: limits[2] };
}

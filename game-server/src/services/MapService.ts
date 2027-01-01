import { currentMonsterCells } from './MonsterDiscovery';
import fs from 'fs';
import path from 'path';
import { playerProfile } from '../types/playerProfile.types';

const MAP_FILE = path.join(__dirname, '../data/map_70x20.json');
const PROFILES_FILE = path.resolve(__dirname, '../data/profiles.json');

const SUB_COLS = 9;
const START_CELL = { x: 34, y: 11 };
const MAX_PLAYERS_PER_BIG_CELL = 8;

interface SubCell {
	key: string;
	innerIndex: number;
	terrain: string; // Например "Forest"
	cellsCount: number;
}

interface BigCell {
	key: string;
	x: number;
	y: number;
	subCells: SubCell[];
}

interface MapData {
	meta: { bigWidth: number; bigHeight: number };
	map: BigCell[];
}

// Интерфейс того, что возвращает сервис
export interface CellAssignment {
	key: string; // "34-11-41"
	terrain: string;
	cellsCount: number;
}

interface ProfilesFileSchema {
	profiles: playerProfile[];
}

function getNeighborIndexes(index: number, cols: number): number[] {
	const row = Math.floor((index - 1) / cols);
	const col = (index - 1) % cols;
	const neighbors: number[] = [];

	for (let dr = -1; dr <= 1; dr++) {
		for (let dc = -1; dc <= 1; dc++) {
			if (dr === 0 && dc === 0) continue;
			const nr = row + dr;
			const nc = col + dc;
			// Проверка границ (0 до cols-1 для индексов массива)
			// 63 ячейки / 9 колонок = 7 строк
			if (nr >= 0 && nr < 7 && nc >= 0 && nc < cols) {
				neighbors.push(nr * cols + nc + 1);
			}
		}
	}
	return neighbors;
}

export class MapService {
	private mapData: MapData | null = null;

	constructor() {
		this.loadMap();
	}

	private loadMap() {
		try {
			if (!fs.existsSync(MAP_FILE)) {
				console.error(`[MapService] Файл карты не найден: ${MAP_FILE}`);
				return;
			}
			const raw = fs.readFileSync(MAP_FILE, 'utf-8');
			this.mapData = JSON.parse(raw);
		} catch (e) {
			console.error('[MapService] Ошибка загрузки карты:', e);
		}
	}

	private getOccupiedCells(): Map<string, string[]> {
		const bigCellMap = new Map<string, string[]>();

		try {
			if (!fs.existsSync(PROFILES_FILE)) return bigCellMap;
			const raw = fs.readFileSync(PROFILES_FILE, 'utf-8');
			const data = JSON.parse(raw) as Partial<ProfilesFileSchema>;

			if (!data.profiles || !Array.isArray(data.profiles)) return bigCellMap;

			for (const profile of data.profiles) {
				const possessions = profile?.possessions;
				if (!Array.isArray(possessions)) continue;

				for (const p of possessions) {
					const key = p?.cellKey;
					if (typeof key !== 'string' || key.length === 0) continue;

					const parts = key.split('-');
					if (parts.length !== 3) continue;

					const bigKey = `${parts[0]}-${parts[1]}`;
					if (!bigCellMap.has(bigKey)) bigCellMap.set(bigKey, []);
					bigCellMap.get(bigKey)!.push(key);
				}
			}
		} catch (e) {
			console.error('[MapService] Ошибка чтения profiles.json:', e);
		}

		return bigCellMap;
	}

	// Теперь возвращаем объект CellAssignment или null
	public assignCell(): CellAssignment | null {
		if (!this.mapData) return null;

		const occupied = this.getOccupiedCells();
		const monsterCells = currentMonsterCells();
		const { bigWidth, bigHeight } = this.mapData.meta;

		const queue: { x: number; y: number }[] = [START_CELL];
		const visited = new Set<string>();
		visited.add(`${START_CELL.x}-${START_CELL.y}`);

		while (queue.length > 0) {
			const current = queue.shift()!;
			const currentKey = `${current.x}-${current.y}`;

			const playersInCell = occupied.get(currentKey)?.length || 0;

			if (playersInCell < MAX_PLAYERS_PER_BIG_CELL) {
				const bigCellData = this.mapData.map.find((c) => c.key === currentKey);

				if (bigCellData && bigCellData.subCells.length > 0) {
					const occupiedIndices = new Set(
						(occupied.get(currentKey) || []).map((k) =>
							parseInt(k.split('-')[2], 10)
						)
					);

					const candidates: SubCell[] = [];

					for (const subCell of bigCellData.subCells) {
						if (occupiedIndices.has(subCell.innerIndex) || monsterCells.has(`${currentKey}-${subCell.innerIndex}`)) continue;

						const neighbors = getNeighborIndexes(subCell.innerIndex, SUB_COLS);
						let hasNeighbor = false;

						for (const nIndex of neighbors) {
							if (occupiedIndices.has(nIndex)) {
								hasNeighbor = true;
								break;
							}
						}

						if (!hasNeighbor) candidates.push(subCell);
					}

					if (candidates.length > 0) {
						const pick =
							candidates[Math.floor(Math.random() * candidates.length)];

						return {
							key: `${currentKey}-${pick.innerIndex}`,
							terrain: pick.terrain,
							cellsCount: pick.cellsCount,
						};
					}
				}
			}

			// BFS поиск соседних больших клеток
			const deltas = [
				{ dx: 1, dy: 0 },
				{ dx: -1, dy: 0 },
				{ dx: 0, dy: 1 },
				{ dx: 0, dy: -1 },
				{ dx: 1, dy: 1 },
				{ dx: -1, dy: -1 },
				{ dx: 1, dy: -1 },
				{ dx: -1, dy: 1 },
			];

			for (const delta of deltas) {
				const nx = current.x + delta.dx;
				const ny = current.y + delta.dy;
				const nKey = `${nx}-${ny}`;

				if (
					nx > 0 &&
					nx <= bigWidth &&
					ny > 0 &&
					ny <= bigHeight &&
					!visited.has(nKey)
				) {
					visited.add(nKey);
					queue.push({ x: nx, y: ny });
				}
			}
		}

		return null;
	}
}

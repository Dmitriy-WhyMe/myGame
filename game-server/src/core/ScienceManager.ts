import fs from 'fs';
import path from 'path';
import { DEFAULT_SCIENCE } from '../config/science';
import {
	ActiveScienceStudy,
	ScienceBranch,
	ScienceLevel,
	ScienceNode,
	ScienceState,
} from '../types/science.types';

const SCIENCE_TREE_FILE = path.resolve(__dirname, '..', 'data', 'scienceTree.json');

export class ScienceManager {
	private science: ScienceState;
	private scienceTree: ScienceBranch[];
	private productionInterval: NodeJS.Timeout | null = null;
	private readonly UPDATE_INTERVAL = 1000;
	private lastProductionUpdate = Date.now();

	constructor(initialScience?: ScienceState) {
		const now = Date.now();
		this.scienceTree = this.loadScienceTree();

		this.science = initialScience
			? this.cloneScience(initialScience, now)
			: {
			productionPerHour: DEFAULT_SCIENCE.baseScienceProductionPerHour,
			lastUpdated: now,
			activeStudy: null,
			progressByScienceId: {},
			completedScienceLevels: {},
		};
		this.lastProductionUpdate = this.science.lastUpdated || now;
		this.recalcFinishAt(now);
		this.startProductionLoop();
	}

	private cloneScience(science: ScienceState, now: number): ScienceState {
		const activeStudy = science.activeStudy
			? {
					scienceId: String(science.activeStudy.scienceId),
					level: Number(science.activeStudy.level) || 1,
					title: String(science.activeStudy.title || ''),
					progress: Number(science.activeStudy.progress) || 0,
					required: Number(science.activeStudy.required) || 0,
					startedAt: Number(science.activeStudy.startedAt) || now,
					finishAt:
						typeof science.activeStudy.finishAt === 'number'
							? science.activeStudy.finishAt
							: null,
				}
			: null;

		return {
			productionPerHour:
				Number(science.productionPerHour) ||
				DEFAULT_SCIENCE.baseScienceProductionPerHour,
			lastUpdated: Number(science.lastUpdated) || now,
			activeStudy,
			progressByScienceId: { ...(science.progressByScienceId ?? {}) },
			completedScienceLevels: { ...(science.completedScienceLevels ?? {}) },
		};
	}

	private loadScienceTree(): ScienceBranch[] {
		try {
			if (!fs.existsSync(SCIENCE_TREE_FILE)) return [];
			const parsed = JSON.parse(fs.readFileSync(SCIENCE_TREE_FILE, 'utf-8'));
			return Array.isArray(parsed) ? (parsed as ScienceBranch[]) : [];
		} catch {
			return [];
		}
	}

	private findScience(scienceId: string): ScienceNode | null {
		for (const branch of this.scienceTree) {
			const science = branch.sciences.find((item) => item.id === scienceId);
			if (science) return science;
		}
		return null;
	}

	private createActiveStudy(
		scienceId: string,
		level: number,
		progress: number,
		now: number
	): ActiveScienceStudy | null {
		const science = this.findScience(scienceId);
		if (!science) return null;
		const levelData = this.getScienceLevel(science, level);
		if (!levelData) return null;

		return {
			scienceId: science.id,
			level: levelData.level,
			title: this.getScienceLevelTitle(science, levelData),
			progress: Math.max(0, Math.min(progress, levelData.cost)),
			required: levelData.cost,
			startedAt: now,
			finishAt: null,
		};
	}

	private getScienceLevel(
		science: ScienceNode,
		level: number
	): ScienceLevel | null {
		return science.levels.find((item) => item.level === level) ?? null;
	}

	private getNextScienceLevel(science: ScienceNode): ScienceLevel | null {
		const completedLevel = this.science.completedScienceLevels[science.id] ?? 0;
		return this.getScienceLevel(science, completedLevel + 1);
	}

	private getScienceLevelTitle(
		science: ScienceNode,
		levelData: ScienceLevel
	): string {
		return levelData.title ?? `${science.title} ${this.formatLevel(levelData.level)}`;
	}

	private formatLevel(level: number): string {
		const romanLevels: Record<number, string> = {
			1: 'I',
			2: 'II',
			3: 'III',
			4: 'IV',
			5: 'V',
			6: 'VI',
			7: 'VII',
			8: 'VIII',
			9: 'IX',
			10: 'X',
		};

		return romanLevels[level] ?? `${level}`;
	}

	private syncActiveProgress(): void {
		const active = this.science.activeStudy;
		if (!active) return;
		this.science.progressByScienceId[this.getProgressKey(active.scienceId, active.level)] =
			active.progress;
	}

	private completeActiveScienceIfReady(): void {
		const active = this.science.activeStudy;
		if (!active || active.progress < active.required) return;

		active.progress = active.required;
		this.science.progressByScienceId[this.getProgressKey(active.scienceId, active.level)] =
			active.required;

		this.science.completedScienceLevels[active.scienceId] = Math.max(
			this.science.completedScienceLevels[active.scienceId] ?? 0,
			active.level
		);

		this.science.activeStudy = null;
		this.recalcFinishAt(Date.now());
	}

	private getProgressKey(scienceId: string, level: number): string {
		return `${scienceId}:${level}`;
	}

	private hasCompletedRequirements(levelData: ScienceLevel): boolean {
		return levelData.requires.every(
			(requirement) =>
				(this.science.completedScienceLevels[requirement.scienceId] ?? 0) >=
				requirement.level
		);
	}

	private recalcFinishAt(now: number): void {
		const active = this.science.activeStudy;
		if (!active || this.science.productionPerHour <= 0) {
			if (active) active.finishAt = null;
			return;
		}

		const remaining = Math.max(0, active.required - active.progress);
		active.finishAt =
			remaining > 0
				? now + (remaining / this.science.productionPerHour) * 3600 * 1000
				: now;
	}

	private startProductionLoop(): void {
		this.productionInterval = setInterval(() => {
			this.updateProduction();
		}, this.UPDATE_INTERVAL);
	}

	private updateProduction(): void {
		const now = Date.now();
		const timePassedSeconds = (now - this.lastProductionUpdate) / 1000;
		if (timePassedSeconds <= 0) return;

		const active = this.science.activeStudy;
		if (active && active.progress < active.required) {
			const productionPerSecond = this.science.productionPerHour / 3600;
			const produced = productionPerSecond * timePassedSeconds;
			active.progress = Math.min(active.progress + produced, active.required);
			this.syncActiveProgress();
			this.completeActiveScienceIfReady();
		}

		this.science.lastUpdated = now;
		this.lastProductionUpdate = now;
		this.recalcFinishAt(now);
	}

	public setProductionRate(buildingsProductionPerHour: number): void {
		this.updateProduction();
		this.science.productionPerHour =
			DEFAULT_SCIENCE.baseScienceProductionPerHour +
			Math.max(0, buildingsProductionPerHour || 0);
		this.recalcFinishAt(Date.now());
	}

	public selectScience(scienceId: string): { success: boolean; error?: string } {
		if (typeof scienceId !== 'string' || scienceId.trim().length === 0) {
			return { success: false, error: 'scienceId is required' };
		}

		this.updateProduction();

		const nextScience = this.findScience(scienceId);
		if (!nextScience) return { success: false, error: 'Science not found' };

		this.syncActiveProgress();
		this.completeActiveScienceIfReady();

		const current = this.science.activeStudy;
		if (current?.scienceId === scienceId) return { success: true };

		const nextLevel = this.getNextScienceLevel(nextScience);
		if (!nextLevel) {
			return { success: false, error: 'Science already has max level' };
		}

		if (!this.hasCompletedRequirements(nextLevel)) {
			return { success: false, error: 'Science requirements are not completed' };
		}

		const now = Date.now();
		const carriedProgress = current?.progress ?? 0;
		const progressKey = this.getProgressKey(scienceId, nextLevel.level);
		const savedProgress = this.science.progressByScienceId[progressKey] ?? 0;
		const nextProgress = Math.max(savedProgress, carriedProgress);
		const nextStudy = this.createActiveStudy(
			scienceId,
			nextLevel.level,
			nextProgress,
			now
		);
		if (!nextStudy) return { success: false, error: 'Science not found' };

		if (current) {
			this.science.progressByScienceId[
				this.getProgressKey(current.scienceId, current.level)
			] = 0;
		}

		this.science.activeStudy = nextStudy;
		this.syncActiveProgress();
		this.completeActiveScienceIfReady();
		this.science.lastUpdated = now;
		this.lastProductionUpdate = now;
		this.recalcFinishAt(now);

		return { success: true };
	}

	public getScience(): ScienceState {
		this.updateProduction();
		return {
			...this.science,
			activeStudy: this.science.activeStudy
				? { ...this.science.activeStudy }
				: null,
			progressByScienceId: { ...this.science.progressByScienceId },
			completedScienceLevels: { ...this.science.completedScienceLevels },
		};
	}

	public getCompletedScienceLevels(): Record<string, number> {
		this.updateProduction();
		return { ...this.science.completedScienceLevels };
	}

	public getScienceTree(): ScienceBranch[] {
		return this.scienceTree.map((branch) => ({
			...branch,
			sciences: (branch.sciences ?? []).map((science) => ({
				...science,
				levels: (science.levels ?? []).map((level) => ({
					...level,
					requires: (level.requires ?? []).map((requirement) => ({
						...requirement,
					})),
					effects: [...(level.effects ?? [])],
				})),
			})),
		}));
	}

	public stop(): void {
		if (this.productionInterval) {
			clearInterval(this.productionInterval);
			this.productionInterval = null;
		}
	}
}

import { getConstruction } from '../config/construction/loader';
import { getResearchersConfig } from '../config/researchers/loader';
import {
	getCitySettlementProductionMultiplier,
	getEconomicResourceProductionMultiplier,
	getEconomicWarehouseCapacityMultiplier,
} from '../config/science';
import {
	getAllBuildingTemplates as getAllBuildingTemplatesFromCatalog,
	getBuildingTemplate as getBuildingTemplateById,
	MAIN_BUILDING_ID,
	type BuildingTemplate,
} from './buildings/catalog';
import { toPublicBuilding as serializePublicBuilding } from './buildings/publicBuilding';
import {
	consumeReadyTraining,
	enqueueTraining,
	type TrainingQueue,
} from './buildings/trainingQueue';
import {
	PlayerBuilding,
	type BuildingTooltipStats,
	BuildingType,
	BuildingLocation,
	CombatBuilding,
	ConstructionCost,
	Building,
} from '../types/buildings.types';
import { ResourceType, type ResourceProductionSource, type ResourceProductionBreakdown } from '../types/resources.types';

export type CompletedBuildingInfo = {
	id: string;
	buildingTemplateId: number;
	type: BuildingType;
	prevLevel: number;
	newLevel: number;
	isNew: boolean;
	location: BuildingLocation;
	cellPosition: number;
};

type ResearchersMeta = {
	cityId: number;
	timeMultiplier: number;
	deathMultiplier: number;
};

type TrainingPayment = () => { success: boolean; error?: string };

type ResearchersTrainingQueue = TrainingQueue;
type SpiesTrainingQueue = TrainingQueue;
type ShadowGuardsTrainingQueue = TrainingQueue;
type PortersTrainingQueue = TrainingQueue;
type CombatTrainingQueue = TrainingQueue;

const RESEARCHER_TRAINING_MS = 30 * 1000;
const SPY_TRAINING_MS = 30 * 1000;
const SHADOW_GUARD_TRAINING_MS = 30 * 1000;
const DEFAULT_PORTER_TRAINING_MS = 30 * 1000;
const DEFAULT_PORTER_ORDER_LIMIT = 50;
const DEFAULT_COMBAT_TRAINING_MS = DEFAULT_PORTER_TRAINING_MS;
const DEFAULT_COMBAT_ORDER_LIMIT = DEFAULT_PORTER_ORDER_LIMIT;

export class BuildingManager {
	private playerBuildings: PlayerBuilding[] = [];
	private constructionQueue: string[] = [];
	private researchersMetaByBuildingId: Map<string, ResearchersMeta> = new Map();
	private researchersTrainingByBuildingId: Map<string, ResearchersTrainingQueue> =
		new Map();
	private spiesTrainingByBuildingId: Map<string, SpiesTrainingQueue> = new Map();
	private shadowGuardsTrainingByBuildingId: Map<
		string,
		ShadowGuardsTrainingQueue
	> = new Map();
	private portersTrainingByBuildingId: Map<string, PortersTrainingQueue> =
		new Map();
	private combatTrainingByBuildingId: Map<string, CombatTrainingQueue> =
		this.portersTrainingByBuildingId;

	// сколько свободных жителей доступно под строителей
	private getFreeBuilders?: () => number;

	// занять дополнительных строителей (увеличивает buildersOccupied)
	private reserveBuilders?: (count: number) => boolean;

	// освободить строителей
	private releaseBuilders?: (count: number) => void;

	// Проверка “можно ли стартовать” (обычно ресурсы + базовые условия)
	private canStartConstruction?: (
		cost: ConstructionCost,
		assignedBuilders: number
	) => boolean;

	// Снятие ресурсов и первичное занятие строителей
	private onConstructionStart?: (
		cost: ConstructionCost,
		assignedBuilders: number
	) => void;

	// Хук на завершение/отмену (если нужно)
	private onConstructionEnd?: (
		buildingId: string,
		releasedBuilders: number
	) => void;

	private getConstructionSpeedMultiplier?: () => number;
	private getAdditionalParallelConstructions?: () => number;
	private getCompletedScienceLevels?: () => Record<string, number>;

	constructor(
		initialBuildings?: PlayerBuilding[],
		options?: {
			getFreeBuilders?: () => number;
			reserveBuilders?: (count: number) => boolean;
			releaseBuilders?: (count: number) => void;

			canStartConstruction?: (
				cost: ConstructionCost,
				assignedBuilders: number
			) => boolean;

			onConstructionStart?: (
				cost: ConstructionCost,
				assignedBuilders: number
			) => void;
			onConstructionEnd?: (
				buildingId: string,
				releasedBuilders: number
			) => void;
			getConstructionSpeedMultiplier?: () => number;
			getAdditionalParallelConstructions?: () => number;
			getCompletedScienceLevels?: () => Record<string, number>;
		}
	) {
		this.playerBuildings = initialBuildings || [];

		this.getFreeBuilders = options?.getFreeBuilders;
		this.reserveBuilders = options?.reserveBuilders;
		this.releaseBuilders = options?.releaseBuilders;

		this.canStartConstruction = options?.canStartConstruction;
		this.onConstructionStart = options?.onConstructionStart;
		this.onConstructionEnd = options?.onConstructionEnd;
		this.getConstructionSpeedMultiplier =
			options?.getConstructionSpeedMultiplier;
		this.getAdditionalParallelConstructions =
			options?.getAdditionalParallelConstructions;
		this.getCompletedScienceLevels = options?.getCompletedScienceLevels;

		this.rebuildQueueFromState();
		this.tryStartConstructions();
	}

	private getConstructionConfig() {
		const construction = getConstruction();
		const scienceMultiplier = Math.max(
			1,
			this.getConstructionSpeedMultiplier?.() ?? 1
		);

		return {
			...construction,
			baseMaxParallelConstructions:
				construction.baseMaxParallelConstructions +
				Math.max(
					0,
					Math.floor(this.getAdditionalParallelConstructions?.() ?? 0)
				),
			constructionSpeedMultiplier:
				construction.constructionSpeedMultiplier * scienceMultiplier,
		};
	}

	private getResearchersCfg() {
		return getResearchersConfig();
	}

	private ensureSpecialBuildingResearchers(
		pb: PlayerBuilding,
		cityIdOverride?: number
	): void {
		const template = this.getBuildingTemplate(pb.buildingId);
		if (
			!template ||
			template.type !== BuildingType.Special ||
			!template.levels.some((level) => typeof level.numberResearchers === 'number')
		) {
			return;
		}

		const cfg = this.getResearchersCfg();
		const cityId =
			typeof cityIdOverride === 'number' ? cityIdOverride : cfg.cityId;

		if (!pb.researchers) {
			pb.researchers = {
				totalResearchers: cfg.totalResearchers,
				aliveResearchers: cfg.totalResearchers,
				trainingInProgress: 0,
			};
		}

		if (!this.researchersMetaByBuildingId.has(pb.id)) {
			this.researchersMetaByBuildingId.set(pb.id, {
				cityId,
				timeMultiplier: cfg.timeMultiplier,
				deathMultiplier: cfg.deathMultiplier,
			});
		}

		if (!this.researchersTrainingByBuildingId.has(pb.id)) {
			this.researchersTrainingByBuildingId.set(pb.id, []);
		}
	}

	private applyResearchersTraining(pb: PlayerBuilding, now = Date.now()): void {
		if (!pb.researchers) return;

		const queue = this.researchersTrainingByBuildingId.get(pb.id) ?? [];
		const { completed, nextReadyAt } = consumeReadyTraining(queue, now);

		if (completed > 0) {
			pb.researchers.totalResearchers += completed;
			pb.researchers.aliveResearchers += completed;
		}

		pb.researchers.trainingInProgress = queue.length;
		pb.researchers.nextReadyAt = nextReadyAt;

		this.researchersTrainingByBuildingId.set(pb.id, queue);
	}

	private enqueueResearchersTraining(pb: PlayerBuilding, count: number): void {
		const queue = this.researchersTrainingByBuildingId.get(pb.id) ?? [];
		const now = Date.now();
		enqueueTraining(queue, count, RESEARCHER_TRAINING_MS, now);

		this.researchersTrainingByBuildingId.set(pb.id, queue);
		this.applyResearchersTraining(pb, now);
	}

	private ensureSpyGuildSpies(pb: PlayerBuilding): void {
		const template = this.getBuildingTemplate(pb.buildingId);
		if (
			!template ||
			template.type !== BuildingType.Special ||
			!template.levels.some((level) => typeof level.numberSpies === 'number')
		) {
			return;
		}

		if (!pb.spies) {
			pb.spies = {
				totalSpies: 0,
				aliveSpies: 0,
				trainingInProgress: 0,
			};
		}

		if (!this.spiesTrainingByBuildingId.has(pb.id)) {
			this.spiesTrainingByBuildingId.set(pb.id, []);
		}
	}

	private applySpiesTraining(pb: PlayerBuilding, now = Date.now()): void {
		if (!pb.spies) return;

		const queue = this.spiesTrainingByBuildingId.get(pb.id) ?? [];
		const { completed, nextReadyAt } = consumeReadyTraining(queue, now);

		if (completed > 0) {
			pb.spies.totalSpies += completed;
			pb.spies.aliveSpies += completed;
		}

		pb.spies.trainingInProgress = queue.length;
		pb.spies.nextReadyAt = nextReadyAt;

		this.spiesTrainingByBuildingId.set(pb.id, queue);
	}

	private enqueueSpiesTraining(pb: PlayerBuilding, count: number): void {
		const queue = this.spiesTrainingByBuildingId.get(pb.id) ?? [];
		const now = Date.now();
		enqueueTraining(queue, count, SPY_TRAINING_MS, now);

		this.spiesTrainingByBuildingId.set(pb.id, queue);
		this.applySpiesTraining(pb, now);
	}

	private ensureShadowGuardBuildingGuards(pb: PlayerBuilding): void {
		const template = this.getBuildingTemplate(pb.buildingId);
		if (
			!template ||
			template.type !== BuildingType.Special ||
			!template.levels.some(
				(level) => typeof level.numberShadowGuards === 'number'
			)
		) {
			return;
		}

		if (!pb.shadowGuards) {
			pb.shadowGuards = {
				totalShadowGuards: 0,
				aliveShadowGuards: 0,
				trainingInProgress: 0,
			};
		}

		if (!this.shadowGuardsTrainingByBuildingId.has(pb.id)) {
			this.shadowGuardsTrainingByBuildingId.set(pb.id, []);
		}
	}

	private applyShadowGuardsTraining(
		pb: PlayerBuilding,
		now = Date.now()
	): void {
		if (!pb.shadowGuards) return;

		const queue = this.shadowGuardsTrainingByBuildingId.get(pb.id) ?? [];
		const { completed, nextReadyAt } = consumeReadyTraining(queue, now);

		if (completed > 0) {
			pb.shadowGuards.totalShadowGuards += completed;
			pb.shadowGuards.aliveShadowGuards += completed;
		}

		pb.shadowGuards.trainingInProgress = queue.length;
		pb.shadowGuards.nextReadyAt = nextReadyAt;

		this.shadowGuardsTrainingByBuildingId.set(pb.id, queue);
	}

	private enqueueShadowGuardsTraining(pb: PlayerBuilding, count: number): void {
		const queue = this.shadowGuardsTrainingByBuildingId.get(pb.id) ?? [];
		const now = Date.now();
		enqueueTraining(queue, count, SHADOW_GUARD_TRAINING_MS, now);

		this.shadowGuardsTrainingByBuildingId.set(pb.id, queue);
		this.applyShadowGuardsTraining(pb, now);
	}

	// ===== Combat units =====
	private ensureCombatBuildingPorters(pb: PlayerBuilding): void {
		const template = this.getBuildingTemplate(pb.buildingId);
		if (
			!template ||
			template.type !== BuildingType.Combat ||
			!template.unit?.type
		) {
			return;
		}

		const unitType = template.unit.type;

		if (!pb.combatUnits) {
			pb.combatUnits = {
				unitType,
				total: 0,
				alive: 0,
				trainingInProgress: 0,
			};
		} else {
			pb.combatUnits.unitType = unitType;
		}

		if (!this.combatTrainingByBuildingId.has(pb.id)) {
			this.combatTrainingByBuildingId.set(pb.id, []);
		}
	}

	private applyPortersTraining(pb: PlayerBuilding, now = Date.now()): void {
		if (!pb.combatUnits) return;

		const queue = this.combatTrainingByBuildingId.get(pb.id) ?? [];
		const { completed } = consumeReadyTraining(queue, now);

		if (completed > 0) {
			pb.combatUnits.total += completed;
			pb.combatUnits.alive += completed;
		}

		this.normalizePortersTrainingSpeed(pb, queue, now);

		pb.combatUnits.trainingInProgress = queue.length;
		pb.combatUnits.nextReadyAt = queue.length > 0 ? queue[0] : undefined;

		this.combatTrainingByBuildingId.set(pb.id, queue);
	}

	private normalizePortersTrainingSpeed(
		pb: PlayerBuilding,
		queue: PortersTrainingQueue,
		now = Date.now()
	): void {
		if (queue.length === 0) return;

		const { trainingMs } = this.getPorterLevelSettings(pb);
		const currentStepMs =
			queue.length > 1 ? queue[1] - queue[0] : queue[0] - now;

		if (currentStepMs <= trainingMs) return;

		const firstRemainingMs = Math.max(0, queue[0] - now);
		const firstProgress = Math.max(
			0,
			Math.min(1, 1 - firstRemainingMs / currentStepMs)
		);
		const firstNewRemainingMs = Math.max(
			1,
			Math.ceil(trainingMs * (1 - firstProgress))
		);

		for (let index = 0; index < queue.length; index += 1) {
			queue[index] =
				index === 0
					? now + firstNewRemainingMs
					: now + firstNewRemainingMs + trainingMs * index;
		}
	}

	private getPorterLevelSettings(
		pb: PlayerBuilding,
		template?: CombatBuilding,
		level = pb.level
	): { maxOrderCount: number; trainingMs: number } {
		const buildingTemplate =
			template ?? this.getBuildingTemplate(pb.buildingId);
		const currentLevel =
			buildingTemplate?.type === BuildingType.Combat
				? buildingTemplate.levels.find((item) => item.level === level)
				: undefined;

		const maxOrderCount =
			typeof currentLevel?.maxUnitOrderCount === 'number'
				? Math.max(1, Math.floor(currentLevel.maxUnitOrderCount))
				: DEFAULT_COMBAT_ORDER_LIMIT;
		const trainingMs =
			typeof currentLevel?.unitTrainingTimeSec === 'number'
				? Math.max(1, currentLevel.unitTrainingTimeSec) * 1000
				: DEFAULT_COMBAT_TRAINING_MS;

		return { maxOrderCount, trainingMs };
	}

	private reschedulePortersTrainingAfterLevelChange(
		pb: PlayerBuilding,
		prevLevel: number,
		now = Date.now()
	): void {
		if (!pb.combatUnits) return;

		const template = this.getBuildingTemplate(pb.buildingId);
		if (
			!template ||
			template.type !== BuildingType.Combat ||
			!template.unit?.type
		) {
			return;
		}

		const queue = this.combatTrainingByBuildingId.get(pb.id) ?? [];
		if (queue.length === 0) return;

		const oldTrainingMs = this.getPorterLevelSettings(
			pb,
			template,
			prevLevel
		).trainingMs;
		const newTrainingMs = this.getPorterLevelSettings(pb, template).trainingMs;

		if (newTrainingMs === oldTrainingMs) return;

		const firstRemainingMs = Math.max(0, queue[0] - now);
		const firstProgress = Math.max(
			0,
			Math.min(1, 1 - firstRemainingMs / oldTrainingMs)
		);
		const firstNewRemainingMs = Math.max(
			1,
			Math.ceil(newTrainingMs * (1 - firstProgress))
		);

		const nextQueue = queue.map((_, index) =>
			index === 0
				? now + firstNewRemainingMs
				: now + firstNewRemainingMs + newTrainingMs * index
		);

		this.combatTrainingByBuildingId.set(pb.id, nextQueue);
		pb.combatUnits.trainingInProgress = nextQueue.length;
		pb.combatUnits.nextReadyAt = nextQueue[0];
	}

	private enqueuePortersTraining(pb: PlayerBuilding, count: number): void {
		const queue = this.combatTrainingByBuildingId.get(pb.id) ?? [];
		const now = Date.now();
		const { trainingMs } = this.getPorterLevelSettings(pb);
		enqueueTraining(queue, count, trainingMs, now);

		this.combatTrainingByBuildingId.set(pb.id, queue);
		this.applyPortersTraining(pb, now);
	}

	private cleanupResearchersState(buildingId: string): void {
		this.researchersMetaByBuildingId.delete(buildingId);
		this.researchersTrainingByBuildingId.delete(buildingId);
		this.spiesTrainingByBuildingId.delete(buildingId);
		this.shadowGuardsTrainingByBuildingId.delete(buildingId);
		this.combatTrainingByBuildingId.delete(buildingId);
	}

	private refreshTrainableUnits(pb: PlayerBuilding, now = Date.now()): void {
		this.ensureSpecialBuildingResearchers(pb);
		this.applyResearchersTraining(pb, now);
		this.ensureSpyGuildSpies(pb);
		this.applySpiesTraining(pb, now);
		this.ensureShadowGuardBuildingGuards(pb);
		this.applyShadowGuardsTraining(pb, now);
		this.ensureCombatBuildingPorters(pb);
		this.applyPortersTraining(pb, now);
	}

	private rebuildQueueFromState() {
		this.constructionQueue = this.playerBuildings
			.filter((b) => b.isQueued)
			.map((b) => b.id);

		this.recalculateQueuePositions();
	}

	private getActiveConstructionCount(): number {
		return this.playerBuildings.filter((b) => b.isConstructing).length;
	}

	/**
	 * ✅ Приоритет A:
	 * 1) докидываем свободных строителей в активные “частичные” стройки (ускоряем их)
	 * 2) пытаемся стартовать новые из очереди
	 */
	public processQueue(now = Date.now()): void {
		this.rebalanceActiveConstructions(now);
		this.tryStartConstructions(now);
	}

	private getLevelData(template: BuildingTemplate, level: number) {
		return template.levels.find((l) => l.level === level) ?? template.levels[0];
	}

	private getCostForTargetLevel(
		template: BuildingTemplate,
		targetLevel: number
	): ConstructionCost | null {
		const levelData = this.getLevelData(template, targetLevel);
		return levelData?.constructionCost ?? null;
	}

	private getBaseTimeSecForTargetLevel(
		template: BuildingTemplate,
		targetLevel: number
	): number {
		const levelData = this.getLevelData(template, targetLevel);
		return levelData?.upgradeTimeSec ?? 0;
	}

	/**
	 * Обновить прогресс стройки по модели workRemaining:
	 * workRemaining -= elapsedSec * assignedBuilders * speedMultiplier
	 * затем пересчитать constructionEndTime.
	 */
	private tickConstruction(pb: PlayerBuilding, now: number): void {
		if (!pb.isConstructing) return;

		const { constructionSpeedMultiplier } = this.getConstructionConfig();
		const mult = Math.max(1, constructionSpeedMultiplier || 1);

		const required = pb.constructionRequiredBuilders ?? 0;

		// Если у здания вообще нет builder-механики (required=0) — endTime фиксированный
		if (!required || required <= 0) return;

		const assigned = Math.max(1, pb.constructionWorkersAssigned ?? 1);

		// Инициализация на всякий случай (если пришло из старого состояния)
		if (typeof pb.constructionBaseTimeSec !== 'number')
			pb.constructionBaseTimeSec = 0;
		if (typeof pb.constructionWorkRemainingSec !== 'number') {
			pb.constructionWorkRemainingSec = Math.max(
				0,
				pb.constructionBaseTimeSec * required
			);
		}
		if (typeof pb.constructionLastUpdate !== 'number') {
			pb.constructionLastUpdate = now;
		}

		const last = pb.constructionLastUpdate!;
		const elapsedSec = Math.max(0, (now - last) / 1000);

		if (elapsedSec > 0) {
			const previousRemaining = pb.constructionWorkRemainingSec ?? 0;
			const workDone = elapsedSec * assigned * mult;
			pb.constructionWorkRemainingSec = Math.max(0, previousRemaining - workDone);
			pb.constructionLastUpdate = now;

			if (previousRemaining > 0 && workDone >= previousRemaining) {
				pb.constructionEndTime =
					last + (previousRemaining / (assigned * mult)) * 1000;
				pb.constructionLastUpdate = pb.constructionEndTime;
				return;
			}
		}

		// Если работа закончилась — считаем готовым прямо сейчас
		if ((pb.constructionWorkRemainingSec ?? 0) <= 0) {
			pb.constructionEndTime = pb.constructionEndTime ?? now;
			return;
		}

		const timeLeftSec =
			(pb.constructionWorkRemainingSec ?? 0) / (assigned * mult);
		pb.constructionEndTime = now + timeLeftSec * 1000;
	}

	/**
	 * ✅ A: Ускоряем активные частичные стройки, если появились свободные жители.
	 * Вызываем:
	 * - при processQueue()
	 * - после complete/cancel (когда освобождаются строители)
	 */
	private rebalanceActiveConstructions(now: number): void {
		if (!this.getFreeBuilders) return;
		if (!this.reserveBuilders) return;

		const free = Math.max(0, this.getFreeBuilders());
		if (free <= 0) {
			// всё равно стоит тикнуть, чтобы endTime был актуален
			this.tickAllActive(now);
			return;
		}

		// сначала обновляем прогресс по всем активным стройкам (важно!)
		this.tickAllActive(now);

		let freeLeft = free;

		const candidates = this.playerBuildings
			.filter((b) => b.isConstructing)
			.filter((b) => (b.constructionRequiredBuilders ?? 0) > 0)
			.filter(
				(b) =>
					(b.constructionWorkersAssigned ?? 0) <
					(b.constructionRequiredBuilders ?? 0)
			)
			.filter((b) => (b.constructionWorkRemainingSec ?? 0) > 0);

		// FIFO по времени старта
		candidates.sort(
			(a, b) => (a.constructionStartTime ?? 0) - (b.constructionStartTime ?? 0)
		);

		for (const pb of candidates) {
			if (freeLeft <= 0) break;

			const required = pb.constructionRequiredBuilders ?? 0;
			const assigned = pb.constructionWorkersAssigned ?? 0;
			const need = Math.max(0, required - assigned);
			if (need <= 0) continue;

			const add = Math.min(need, freeLeft);
			if (add <= 0) continue;

			// пробуем занять строителей
			const ok = this.reserveBuilders(add);
			if (!ok) break;

			// перед изменением assigned — тик уже был, значит можно менять
			pb.constructionWorkersAssigned = assigned + add;
			freeLeft -= add;

			// сразу пересчитать endTime из текущего remaining
			this.tickConstruction(pb, now);
		}
	}

	private tickAllActive(now: number): void {
		for (const pb of this.playerBuildings) {
			if (!pb.isConstructing) continue;
			this.tickConstruction(pb, now);
		}
	}

	private tryStartConstructions(now = Date.now()): void {
		const { baseMaxParallelConstructions, constructionSpeedMultiplier } =
			this.getConstructionConfig();

		const mult = Math.max(1, constructionSpeedMultiplier || 1);

		let active = this.getActiveConstructionCount();
		let attemptsLeft = this.constructionQueue.length;

		while (
			active < baseMaxParallelConstructions &&
			this.constructionQueue.length > 0 &&
			attemptsLeft > 0
		) {
			const nextId = this.constructionQueue.shift()!;
			attemptsLeft--;

			const building = this.playerBuildings.find((b) => b.id === nextId);
			if (!building) continue;

			const template = this.getBuildingTemplate(building.buildingId);
			if (!template) continue;

			const target = building.targetLevel ?? building.level;
			const cost = this.getCostForTargetLevel(template, target);
			if (!cost) continue;

			const baseSec = this.getBaseTimeSecForTargetLevel(template, target);

			const requiredBuilders = cost.population ?? 0;

			let assignedBuilders = 0;

			if (requiredBuilders > 0) {
				const free = this.getFreeBuilders
					? this.getFreeBuilders()
					: requiredBuilders;
				assignedBuilders = Math.min(requiredBuilders, Math.max(0, free));

				// если нужны строители, но свободных нет — обратно в очередь
				if (assignedBuilders <= 0) {
					building.isQueued = true;
					building.isConstructing = false;
					delete building.constructionEndTime;

					this.constructionQueue.push(nextId);
					continue;
				}
			}

			if (this.canStartConstruction) {
				const ok = this.canStartConstruction(cost, assignedBuilders);
				if (!ok) {
					building.isQueued = true;
					building.isConstructing = false;
					delete building.constructionEndTime;

					this.constructionQueue.push(nextId);
					continue;
				}
			}

			// старт: списать ресурсы и занять initial builders
			if (this.onConstructionStart) {
				this.onConstructionStart(cost, assignedBuilders);
			} else {
				// если нет onConstructionStart, но нужно занять строителей — попробуем напрямую
				if (
					requiredBuilders > 0 &&
					assignedBuilders > 0 &&
					this.reserveBuilders
				) {
					const ok = this.reserveBuilders(assignedBuilders);
					if (!ok) {
						building.isQueued = true;
						building.isConstructing = false;
						delete building.constructionEndTime;
						this.constructionQueue.push(nextId);
						continue;
					}
				}
			}

			building.isQueued = false;
			building.isConstructing = true;

			building.constructionStartTime = now;

			building.constructionWorkersAssigned = assignedBuilders;
			building.constructionRequiredBuilders = requiredBuilders;
			building.constructionBaseTimeSec = baseSec;
			building.constructionLastUpdate = now;

			if (requiredBuilders > 0) {
				// workTotal = baseSec * required
				const workTotal = baseSec * requiredBuilders;
				building.constructionWorkRemainingSec = workTotal;

				// endTime based on assigned
				const assigned = Math.max(1, assignedBuilders);
				const timeLeftSec = workTotal / (assigned * mult);
				building.constructionEndTime = now + timeLeftSec * 1000;
			} else {
				// нет builder-механики: фиксированное время
				building.constructionWorkRemainingSec = undefined;
				building.constructionEndTime = now + (baseSec * 1000) / mult;
			}

			active++;
		}

		this.recalculateQueuePositions();
	}

	private recalculateQueuePositions(): void {
		for (const b of this.playerBuildings) {
			if (b.isQueued) {
				const idx = this.constructionQueue.indexOf(b.id);
				b.queuePosition = idx >= 0 ? idx + 1 : undefined;
			} else {
				b.queuePosition = undefined;
			}
		}
	}

	public enqueueBuilding(
		buildingId: number,
		location: BuildingLocation,
		cellPosition?: number
	): PlayerBuilding | null {
		// Центральное здание не строится через этот метод
		if (buildingId === MAIN_BUILDING_ID) return null;

		const buildingTemplate = this.getBuildingTemplate(buildingId);
		if (!buildingTemplate) return null;

		if (cellPosition && this.isCellOccupied(location, cellPosition))
			return null;

		const newBuilding: PlayerBuilding = {
			id: `building_${Date.now()}_${Math.random()}`,
			buildingId,
			level: 1,
			targetLevel: 1,
			isConstructing: false,
			isQueued: true,
			location,
			cellPosition: cellPosition || this.getNextAvailableCell(location),
			type: buildingTemplate.type,
			lastCollected: Date.now(),
			isNew: true,
		};

		this.playerBuildings.push(newBuilding);
		this.constructionQueue.push(newBuilding.id);

		// A: сначала ускоряем активные частичные, потом стартуем очередь
		this.processQueue();

		return newBuilding;
	}

	public completeBuilding(
		buildingId: string,
		now = Date.now()
	): CompletedBuildingInfo | null {
		const pb = this.playerBuildings.find((b) => b.id === buildingId);
		if (!pb || !pb.isConstructing) return null;

		this.tickConstruction(pb, now);

		const endTime = pb.constructionEndTime;
		if (endTime && now < endTime) return null;
		const completedAt = endTime ?? now;

		const prevLevel = pb.level;
		const wasNew = !!pb.isNew;

		const released = pb.constructionWorkersAssigned ?? 0;

		// снять стройку
		pb.isConstructing = false;
		delete pb.constructionEndTime;

		// очистить work-модель поля
		delete pb.constructionWorkersAssigned;
		delete pb.constructionRequiredBuilders;
		delete pb.constructionBaseTimeSec;
		delete pb.constructionWorkRemainingSec;
		delete pb.constructionLastUpdate;
		delete pb.constructionStartTime;

		// освободить строителей
		if (released > 0 && this.releaseBuilders) {
			this.releaseBuilders(released);
		}
		if (this.onConstructionEnd) {
			this.onConstructionEnd(pb.id, released);
		}

		const template = this.getBuildingTemplate(pb.buildingId);
		if (template) {
			pb.type = template.type;

			this.ensureCombatBuildingPorters(pb);
			this.applyPortersTraining(pb, completedAt);

			if (typeof pb.targetLevel === 'number') {
				pb.level = Math.min(pb.targetLevel, template.maxLevel);
			}

			delete pb.targetLevel;

			if (pb.level !== prevLevel) {
				this.reschedulePortersTrainingAfterLevelChange(
					pb,
					prevLevel,
					completedAt
				);
			}
		}

		this.ensureSpecialBuildingResearchers(pb);

		pb.isNew = false;

		// ✅ ключевое: после освобождения строителей ускоряем частичные стройки и стартуем очередь
		this.processQueue(completedAt);

		return {
			id: pb.id,
			buildingTemplateId: pb.buildingId,
			type: pb.type,
			prevLevel,
			newLevel: pb.level,
			isNew: wasNew,
			location: pb.location,
			cellPosition: pb.cellPosition,
		};
	}

	public completeAllReadyBuildings(): CompletedBuildingInfo[] {
		const completed: CompletedBuildingInfo[] = [];
		const catchUpTo = Date.now();

		let changed = true;
		while (changed) {
			changed = false;

			for (const b of this.playerBuildings) {
				if (!b.isConstructing) continue;

				this.tickConstruction(b, catchUpTo);

				const endTime = b.constructionEndTime;
				if (endTime && endTime <= catchUpTo) {
					const info = this.completeBuilding(b.id, endTime);
					if (info) {
						completed.push(info);
						changed = true;
					}
				}
			}
		}

		return completed;
	}

	public upgradeBuilding(buildingId: string): boolean {
		const pb = this.playerBuildings.find((b) => b.id === buildingId);
		if (!pb || pb.isConstructing || pb.isQueued) return false;

		const template = this.getBuildingTemplate(pb.buildingId);
		if (!template || pb.level >= template.maxLevel) return false;

		const nextLevel = pb.level + 1;
		const nextLevelData = template.levels.find((l) => l.level === nextLevel);
		if (!nextLevelData) return false;

		pb.targetLevel = nextLevel;
		pb.isQueued = true;
		this.constructionQueue.push(pb.id);

		this.processQueue();
		return true;
	}

	public getExtractionBuildingsForResource(
		resourceType: ResourceType
	): PlayerBuilding[] {
		return this.playerBuildings.filter((pb) => {
			if (pb.isNew && (pb.isConstructing || pb.isQueued)) return false;

			const template = this.getBuildingTemplate(pb.buildingId);
			return (
				template?.type === BuildingType.Extraction &&
				pb.type === BuildingType.Extraction &&
				template.resource === resourceType
			);
		});
	}

	public getProductionSourcesForResource(resourceType: ResourceType): ResourceProductionSource[] {
		const sources: ResourceProductionSource[] = [];
		const completedScienceLevels = this.getCompletedScienceLevels?.() ?? {};
		const productionMultiplier = getEconomicResourceProductionMultiplier(
			completedScienceLevels,
			resourceType
		);
		const settlementProductionMultiplier =
			getCitySettlementProductionMultiplier(completedScienceLevels);

		const extraction = this.getExtractionBuildingsForResource(resourceType);

		for (const pb of extraction) {
			const template = this.getBuildingTemplate(pb.buildingId);
			if (!template || template.type !== BuildingType.Extraction) continue;

			const levelData = template.levels.find((l) => l.level === pb.level);
			if (levelData?.extractionSpeedPerHour) {
				const locationMultiplier =
					pb.location === BuildingLocation.Township
						? settlementProductionMultiplier
						: 1;
				sources.push({ buildingId: pb.id, title: template.title, level: pb.level,
					productionPerHour: levelData.extractionSpeedPerHour * productionMultiplier * locationMultiplier });
			}
		}

		return sources;
	}

	public calculateProductionForResource(resourceType: ResourceType): number {
		return this.getProductionSourcesForResource(resourceType).reduce((sum, source) => sum + source.productionPerHour, 0);
	}

	public calculateProductionBreakdown(): ResourceProductionBreakdown {
		return Object.fromEntries(Object.values(ResourceType).map(type => [
			type, this.getProductionSourcesForResource(type),
		])) as ResourceProductionBreakdown;
	}

	public getBuildingEconomicStats(completedScienceLevels = this.getCompletedScienceLevels?.() ?? {}): Record<string, BuildingTooltipStats> {
		const warehouseMultiplier = getEconomicWarehouseCapacityMultiplier(completedScienceLevels);
		const settlementMultiplier = getCitySettlementProductionMultiplier(completedScienceLevels);
		const rows: [string, BuildingTooltipStats][] = [];
		for (const pb of this.playerBuildings) {
			if (pb.isNew && (pb.isConstructing || pb.isQueued)) continue;
			const template = this.getBuildingTemplate(pb.buildingId);
			if (!template || pb.type !== template.type) continue;
			const stats: BuildingTooltipStats = {};
			if (template.type === BuildingType.Extraction) {
				const level = template.levels.find(l => l.level === pb.level);
				if (!level) continue;
				if (typeof level.sciencePerHour === 'number') {
					stats.sciencePerHour = level.sciencePerHour *
						(pb.location === BuildingLocation.Township ? settlementMultiplier : 1);
				}
				if (typeof level.numberOfWorkers === 'number') stats.numberOfWorkers = level.numberOfWorkers;
			} else if (template.type === BuildingType.Municipal || template.type === BuildingType.Main) {
				const level = template.levels.find(l => l.level === pb.level);
				if (!level) continue;
				if (typeof level.capacity === 'number') stats.warehouseCapacity = level.capacity *
					(template.type === BuildingType.Municipal ? warehouseMultiplier : 1);
				if (typeof level.accommodatesPeople === 'number') stats.accommodatesPeople = level.accommodatesPeople;
				if (typeof level.populationGrowth === 'number') stats.populationGrowth = level.populationGrowth;
			}
			if (Object.keys(stats).length > 0) rows.push([pb.id, stats]);
		}
		return Object.fromEntries(rows);
	}

	public getBuildingTooltipStats(production: ResourceProductionBreakdown, economicStats = this.getBuildingEconomicStats()): Record<string, BuildingTooltipStats> {
		const stats = { ...economicStats };
		for (const resource of Object.values(ResourceType)) {
			for (const row of production[resource]) {
				if (row.buildingId === null) continue;
				stats[row.buildingId] = { ...stats[row.buildingId], resource, productionPerHour: row.productionPerHour };
			}
		}
		for (const pb of this.playerBuildings) {
			const queues = [this.combatTrainingByBuildingId, this.researchersTrainingByBuildingId,
				this.spiesTrainingByBuildingId, this.shadowGuardsTrainingByBuildingId];
			for (const queuesById of queues) {
				const queue = queuesById.get(pb.id);
				if (queue?.length) {
					stats[pb.id] = { ...stats[pb.id], trainingReadyAt: queue[queue.length - 1] };
					break;
				}
			}
		}
		return stats;
	}

	public calculateWarehouseCapacity(rows = this.getBuildingEconomicStats()): number {
		// Main capacity is counted separately by ProfileService.
		return this.playerBuildings.reduce((sum, pb) =>
			sum + (pb.type === BuildingType.Municipal ? rows[pb.id]?.warehouseCapacity ?? 0 : 0), 0);
	}

	public calculateScienceProduction(rows = this.getBuildingEconomicStats()): number {
		return this.playerBuildings.reduce((sum, pb) => sum + (rows[pb.id]?.sciencePerHour ?? 0), 0);
	}

	public calculateAllProductions(): Record<ResourceType, number> {
		const productions = {} as Record<ResourceType, number>;

		for (const resourceType of Object.values(ResourceType)) {
			productions[resourceType] =
				this.calculateProductionForResource(resourceType);
		}

		return productions;
	}

	private isCellOccupied(
		location: BuildingLocation,
		cellPosition: number
	): boolean {
		return this.playerBuildings.some(
			(b) => b.location === location && b.cellPosition === cellPosition
		);
	}

	private getNextAvailableCell(location: BuildingLocation): number {
		const occupiedCells = this.playerBuildings
			.filter((b) => b.location === location && b.cellPosition)
			.map((b) => b.cellPosition);

		const maxCells = location === BuildingLocation.Main ? 51 : 32;

		for (let i = 1; i <= maxCells; i++) {
			if (!occupiedCells.includes(i)) return i;
		}

		return occupiedCells.length + 1;
	}

	public getBuildingTemplate(buildingId: number): BuildingTemplate | undefined {
		return getBuildingTemplateById(buildingId);
	}

	public getConstructionCost(
		buildingId: number,
		level = 1
	): ConstructionCost | null {
		const template = this.getBuildingTemplate(buildingId);
		if (!template) return null;

		const levelData = template.levels.find((l) => l.level === level);
		return levelData?.constructionCost ?? null;
	}

	public getUpgradeCost(buildingId: string): ConstructionCost | null {
		const pb = this.playerBuildings.find((b) => b.id === buildingId);
		if (!pb) return null;

		const template = this.getBuildingTemplate(pb.buildingId);
		if (!template) return null;

		const nextLevel = pb.level + 1;
		const nextLevelData = template.levels.find((l) => l.level === nextLevel);

		return nextLevelData?.constructionCost ?? null;
	}

	public moveBuilding(buildingId: string, newCellPosition: number): boolean {
		const pb = this.playerBuildings.find((b) => b.id === buildingId);
		if (!pb || pb.isConstructing) return false;

		if (pb.buildingId === MAIN_BUILDING_ID) return false;
		if (this.isCellOccupied(pb.location, newCellPosition)) return false;

		pb.cellPosition = newCellPosition;
		return true;
	}

	public getPlayerBuilding(buildingId: string): PlayerBuilding | undefined {
		const pb = this.playerBuildings.find((b) => b.id === buildingId);
		if (!pb) return undefined;

		this.refreshTrainableUnits(pb);
		return pb;
	}

	private toPublicBuilding(pb: PlayerBuilding): PlayerBuilding {
		return serializePublicBuilding(
			pb,
			this.getCompletedScienceLevels?.() ?? {}
		);
	}

	public getPlayerBuildings(): PlayerBuilding[] {
		this.playerBuildings.forEach((pb) => this.refreshTrainableUnits(pb));
		const completedScienceLevels = this.getCompletedScienceLevels?.() ?? {};
		return this.playerBuildings.map((pb) =>
			serializePublicBuilding(pb, completedScienceLevels)
		);
	}

	public addResearchersToBuilding(
		buildingId: string,
		count: number,
		options?: { cityId?: number; timeMultiplier?: number; deathMultiplier?: number },
		pay?: TrainingPayment
	): { success: boolean; error?: string; building?: PlayerBuilding } {
		if (!Number.isInteger(count) || count <= 0) {
			return { success: false, error: 'Некорректное количество исследователей' };
		}

		const pb = this.getPlayerBuilding(buildingId);
		if (!pb) return { success: false, error: 'Здание не найдено' };

		if (pb.isConstructing || pb.isQueued) {
			return {
				success: false,
				error: 'Нельзя заказать исследователей в строящемся здании',
			};
		}

		const template = this.getBuildingTemplate(pb.buildingId);
		if (
			!template ||
			template.type !== BuildingType.Special ||
			!template.levels.some((level) => typeof level.numberResearchers === 'number')
		) {
			return {
				success: false,
				error: 'Исследователей можно заказать только в специальном здании',
			};
		}

		this.ensureSpecialBuildingResearchers(pb, options?.cityId);
		if (!pb.researchers) {
			return { success: false, error: 'Не удалось инициализировать исследователей' };
		}

		this.applyResearchersTraining(pb);

		const maxResearchers =
			template.levels.find((level) => level.level === pb.level)?.numberResearchers ??
			0;
		const occupiedResearchers =
			pb.researchers.aliveResearchers + pb.researchers.trainingInProgress;
		const freeSlots = Math.max(0, maxResearchers - occupiedResearchers);

		if (count > freeSlots) {
			return {
				success: false,
				error: `Недостаточно мест для исследователей. Доступно: ${freeSlots}`,
			};
		}

		// All order constraints are checked before spending anything.
		const payment = pay?.();
		if (payment && !payment.success) return payment;
		const cfg = this.getResearchersCfg();
		const currentMeta = this.researchersMetaByBuildingId.get(pb.id) ?? {
			cityId: cfg.cityId,
			timeMultiplier: cfg.timeMultiplier,
			deathMultiplier: cfg.deathMultiplier,
		};

		this.researchersMetaByBuildingId.set(pb.id, {
			cityId:
				typeof options?.cityId === 'number' ? options.cityId : currentMeta.cityId,
			timeMultiplier:
				typeof options?.timeMultiplier === 'number' && options.timeMultiplier > 0
					? options.timeMultiplier
					: currentMeta.timeMultiplier,
			deathMultiplier:
				typeof options?.deathMultiplier === 'number' && options.deathMultiplier > 0
					? options.deathMultiplier
					: currentMeta.deathMultiplier,
		});

		this.enqueueResearchersTraining(pb, count);

		return { success: true, building: this.toPublicBuilding(pb) };
	}

	public addSpiesToBuilding(
		buildingId: string,
		count: number,
		pay?: TrainingPayment
	): { success: boolean; error?: string; building?: PlayerBuilding } {
		if (!Number.isInteger(count) || count <= 0) {
			return { success: false, error: 'Некорректное количество шпионов' };
		}

		const pb = this.getPlayerBuilding(buildingId);
		if (!pb) return { success: false, error: 'Здание не найдено' };

		if (pb.isConstructing || pb.isQueued) {
			return {
				success: false,
				error: 'Нельзя заказать шпионов в строящемся здании',
			};
		}

		const template = this.getBuildingTemplate(pb.buildingId);
		if (
			!template ||
			template.type !== BuildingType.Special ||
			!template.levels.some((level) => typeof level.numberSpies === 'number')
		) {
			return {
				success: false,
				error: 'Шпионов можно заказать только в шпионской гильдии',
			};
		}

		this.ensureSpyGuildSpies(pb);
		if (!pb.spies) {
			return { success: false, error: 'Не удалось инициализировать шпионов' };
		}

		this.applySpiesTraining(pb);

		const maxSpies =
			template.levels.find((level) => level.level === pb.level)?.numberSpies ?? 0;
		const occupiedSpies = pb.spies.aliveSpies + pb.spies.trainingInProgress;
		const freeSlots = Math.max(0, maxSpies - occupiedSpies);

		if (count > freeSlots) {
			return {
				success: false,
				error: `Недостаточно мест для шпионов. Доступно: ${freeSlots}`,
			};
		}

		// All order constraints are checked before spending anything.
		const payment = pay?.();
		if (payment && !payment.success) return payment;
		this.enqueueSpiesTraining(pb, count);

		return { success: true, building: this.toPublicBuilding(pb) };
	}

	public addShadowGuardsToBuilding(
		buildingId: string,
		count: number,
		pay?: TrainingPayment
	): { success: boolean; error?: string; building?: PlayerBuilding } {
		if (!Number.isInteger(count) || count <= 0) {
			return { success: false, error: 'Некорректное количество теневых стражей' };
		}

		const pb = this.getPlayerBuilding(buildingId);
		if (!pb) return { success: false, error: 'Здание не найдено' };

		if (pb.isConstructing || pb.isQueued) {
			return {
				success: false,
				error: 'Нельзя заказать теневых стражей в строящемся здании',
			};
		}

		const template = this.getBuildingTemplate(pb.buildingId);
		if (
			!template ||
			template.type !== BuildingType.Special ||
			!template.levels.some(
				(level) => typeof level.numberShadowGuards === 'number'
			)
		) {
			return {
				success: false,
				error: 'Теневых стражей можно заказать только в штабе Теневой стражи',
			};
		}

		this.ensureShadowGuardBuildingGuards(pb);
		if (!pb.shadowGuards) {
			return {
				success: false,
				error: 'Не удалось инициализировать теневых стражей',
			};
		}

		this.applyShadowGuardsTraining(pb);

		const maxShadowGuards =
			template.levels.find((level) => level.level === pb.level)
				?.numberShadowGuards ?? 0;
		const occupiedShadowGuards =
			pb.shadowGuards.aliveShadowGuards +
			pb.shadowGuards.trainingInProgress;
		const freeSlots = Math.max(0, maxShadowGuards - occupiedShadowGuards);

		if (count > freeSlots) {
			return {
				success: false,
				error: `Недостаточно мест для теневых стражей. Доступно: ${freeSlots}`,
			};
		}

		// All order constraints are checked before spending anything.
		const payment = pay?.();
		if (payment && !payment.success) return payment;
		this.enqueueShadowGuardsTraining(pb, count);

		return { success: true, building: this.toPublicBuilding(pb) };
	}

	public addCombatUnitsToBuilding(
		buildingId: string,
		count: number,
		unitType: string,
		unitTitle: string,
		pay?: TrainingPayment
	): { success: boolean; error?: string; building?: PlayerBuilding } {
		if (!Number.isInteger(count) || count <= 0) {
			return { success: false, error: `Некорректное количество: ${unitTitle}` };
		}

		const pb = this.getPlayerBuilding(buildingId);
		if (!pb) return { success: false, error: 'Здание не найдено' };

		if (pb.isConstructing || pb.isQueued) {
			return {
				success: false,
				error: `Нельзя заказать ${unitTitle} в строящемся здании`,
			};
		}

		const template = this.getBuildingTemplate(pb.buildingId);
		if (
			!template ||
			template.type !== BuildingType.Combat ||
			template.unit?.type !== unitType
		) {
			return {
				success: false,
				error: `${unitTitle} можно заказать только в подходящем боевом здании`,
			};
		}

		this.ensureCombatBuildingPorters(pb);
		if (!pb.combatUnits) {
			return {
				success: false,
				error: `Не удалось инициализировать ${unitTitle}`,
			};
		}

		this.applyPortersTraining(pb);

		const { maxOrderCount } = this.getPorterLevelSettings(pb, template);
		const availableOrderSlots = Math.max(
			0,
			maxOrderCount - pb.combatUnits.trainingInProgress
		);

		if (count > availableOrderSlots) {
			return {
				success: false,
				error: `В этом здании можно заказать ещё ${availableOrderSlots}: ${unitTitle}`,
			};
		}

		// All order constraints are checked before spending anything.
		const payment = pay?.();
		if (payment && !payment.success) return payment;
		this.enqueuePortersTraining(pb, count);

		return { success: true, building: this.toPublicBuilding(pb) };
	}

	public addPortersToBuilding(
		buildingId: string,
		count: number,
		pay?: TrainingPayment
	): { success: boolean; error?: string; building?: PlayerBuilding } {
		return this.addCombatUnitsToBuilding(
			buildingId,
			count,
			'porter',
			'носильщиков',
			pay
		);
	}

	public addWarriorsToBuilding(
		buildingId: string,
		count: number,
		pay?: TrainingPayment
	): { success: boolean; error?: string; building?: PlayerBuilding } {
		return this.addCombatUnitsToBuilding(
			buildingId,
			count,
			'warrior',
			'воинов',
			pay
		);
	}

	public addHorsemenToBuilding(
		buildingId: string,
		count: number,
		pay?: TrainingPayment
	): { success: boolean; error?: string; building?: PlayerBuilding } {
		return this.addCombatUnitsToBuilding(
			buildingId,
			count,
			'horseman',
			'всадников',
			pay
		);
	}

	public addArchersToBuilding(
		buildingId: string,
		count: number,
		pay?: TrainingPayment
	): { success: boolean; error?: string; building?: PlayerBuilding } {
		return this.addCombatUnitsToBuilding(
			buildingId,
			count,
			'archer',
			'лучников',
			pay
		);
	}

	public addFlyingToBuilding(
		buildingId: string,
		count: number,
		pay?: TrainingPayment
	): { success: boolean; error?: string; building?: PlayerBuilding } {
		return this.addCombatUnitsToBuilding(
			buildingId,
			count,
			'flying',
			'летающих',
			pay
		);
	}

	public killOneResearcher(): boolean {
		for (const pb of this.playerBuildings) {
			if (!pb.researchers) continue;
			this.applyResearchersTraining(pb);

			if (pb.researchers.aliveResearchers <= 0) continue;

			pb.researchers.aliveResearchers -= 1;
			return true;
		}

		return false;
	}

	public killAliveSpies(count: number): number {
		let remaining = Math.max(0, Math.floor(count));
		let killed = 0;

		if (remaining <= 0) return 0;

		for (const pb of this.playerBuildings) {
			if (!pb.spies) continue;
			this.applySpiesTraining(pb);

			const current = Math.max(0, pb.spies.aliveSpies);
			if (current <= 0) continue;

			const take = Math.min(current, remaining);
			pb.spies.aliveSpies -= take;
			remaining -= take;
			killed += take;

			if (remaining <= 0) break;
		}

		return killed;
	}

	public killAliveShadowGuards(count: number): number {
		let remaining = Math.max(0, Math.floor(count));
		let killed = 0;

		if (remaining <= 0) return 0;

		for (const pb of this.playerBuildings) {
			if (!pb.shadowGuards) continue;
			this.applyShadowGuardsTraining(pb);

			const current = Math.max(0, pb.shadowGuards.aliveShadowGuards);
			if (current <= 0) continue;

			const take = Math.min(current, remaining);
			pb.shadowGuards.aliveShadowGuards -= take;
			remaining -= take;
			killed += take;

			if (remaining <= 0) break;
		}

		return killed;
	}

	public getBuildingsByLocation(location: BuildingLocation): PlayerBuilding[] {
		return this.playerBuildings.filter((b) => b.location === location);
	}

	public getBuildingAtCell(
		location: BuildingLocation,
		cellPosition: number
	): PlayerBuilding | undefined {
		return this.playerBuildings.find(
			(b) =>
				b.location === location &&
				b.cellPosition === cellPosition &&
				!b.isConstructing
		);
	}

	public getAllBuildingTemplates(): Building[] {
		return getAllBuildingTemplatesFromCatalog();
	}

	public checkBuildingCompletion(buildingId: string): boolean {
		const pb = this.playerBuildings.find((b) => b.id === buildingId);
		if (!pb || !pb.isConstructing) return false;

		const now = Date.now();
		this.tickConstruction(pb, now);

		const endTime = pb.constructionEndTime;
		if (!endTime) return false;
		return now >= endTime;
	}

	public removeBuilding(buildingId: string): boolean {
		const index = this.playerBuildings.findIndex((b) => b.id === buildingId);
		if (index === -1) return false;

		const b = this.playerBuildings[index];

		if (b.buildingId === MAIN_BUILDING_ID) return false;
		if (b.isConstructing || b.isQueued) return false;

		this.cleanupResearchersState(buildingId);
		this.playerBuildings.splice(index, 1);
		return true;
	}

	private removeFromQueue(buildingId: string): void {
		if (!this.constructionQueue.length) return;
		this.constructionQueue = this.constructionQueue.filter(
			(id) => id !== buildingId
		);
	}

	public cancelBuilding(buildingId: string): { ok: boolean; removed: boolean } {
		const index = this.playerBuildings.findIndex((b) => b.id === buildingId);
		if (index === -1) return { ok: false, removed: false };

		const b = this.playerBuildings[index];

		if (b.buildingId === MAIN_BUILDING_ID) return { ok: false, removed: false };

		if (b.isQueued) {
			this.removeFromQueue(buildingId);
			b.isQueued = false;
		}

		if (b.isConstructing) {
			const released = b.constructionWorkersAssigned ?? 0;

			b.isConstructing = false;
			delete b.constructionEndTime;

			delete b.constructionWorkersAssigned;
			delete b.constructionRequiredBuilders;
			delete b.constructionBaseTimeSec;
			delete b.constructionWorkRemainingSec;
			delete b.constructionLastUpdate;
			delete b.constructionStartTime;

			if (released > 0 && this.releaseBuilders) {
				this.releaseBuilders(released);
			}
			if (this.onConstructionEnd) {
				this.onConstructionEnd(b.id, released);
			}
		}

		if (!b.isNew) {
			delete b.targetLevel;
			this.recalculateQueuePositions();

			// ✅ после освобождения строителей ускоряем частичные и стартуем очередь
			this.processQueue();

			return { ok: true, removed: false };
		}

		this.playerBuildings.splice(index, 1);
		this.cleanupResearchersState(buildingId);

		this.recalculateQueuePositions();

		// ✅ после освобождения строителей ускоряем частичные и стартуем очередь
		this.processQueue();

		return { ok: true, removed: true };
	}

	public getBuildingsByType(type: BuildingType): PlayerBuilding[] {
		return this.playerBuildings.filter(
			(b) => b.type === type && !b.isConstructing
		);
	}
}

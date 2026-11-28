import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  BookOpen,
  Castle,
  Coins,
  LockKeyhole,
  Star,
  Swords,
  type LucideIcon,
} from 'lucide-react';
import { useScience } from '@/store/useScienceStore';
import { ActiveScienceStudy, ScienceLevel, ScienceNode } from '@/types/ScienceTypes';
import Tooltip from '@/components/ui/Tooltip/Tooltip';
import { Button } from '@/components/ui/button/Button';
import styles from './ScienceTree.module.sass';

const BRANCH_ICONS: Record<string, LucideIcon> = {
  city: Castle,
  economic: Coins,
  combat: Swords,
  special: Star,
};

const formatDateTime = (timestamp: number | null) => {
  if (!timestamp) return '—';

  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
};

const formatNumber = (value: number) => Math.floor(value).toLocaleString('ru-RU');

const getProgressKey = (scienceId: string, level: number) => `${scienceId}:${level}`;

const isDetailedEffect = (effect: string) =>
  /^(Атака|Защита|Здоровье|Стоимость тренировки|Вместимость):/.test(effect);

const splitEffect = (effect: string) => {
  const separatorIndex = effect.indexOf(':');

  if (separatorIndex < 0) {
    return { label: effect, value: '' };
  }

  return {
    label: effect.slice(0, separatorIndex).trim(),
    value: effect.slice(separatorIndex + 1).trim(),
  };
};

const formatLevel = (level: number) => {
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
};

const useGrabScroll = () => {
  const laneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const lane = laneRef.current;
    if (!lane) return undefined;

    let drag: {
      pointerId: number;
      startX: number;
      scrollLeft: number;
      moved: boolean;
    } | null = null;
    let suppressClick = false;
    const interactive = 'button, a, input, select, textarea, [role="button"]';

    const syncGrabState = () => {
      lane.classList.toggle(
        styles.ScienceTree__nodes_canGrab,
        lane.scrollWidth > lane.clientWidth + 1,
      );
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      const bounds = lane.getBoundingClientRect();
      suppressClick = false;

      if (
        event.pointerType !== 'mouse' ||
        event.button !== 0 ||
        !(target instanceof Element) ||
        target.closest(interactive) ||
        lane.scrollWidth <= lane.clientWidth + 1 ||
        event.clientY >= bounds.top + lane.clientHeight
      ) {
        return;
      }

      drag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        scrollLeft: lane.scrollLeft,
        moved: false,
      };
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;

      const distance = event.clientX - drag.startX;
      if (!drag.moved && Math.abs(distance) < 5) return;

      if (!drag.moved) {
        drag.moved = true;
        lane.setPointerCapture(event.pointerId);
        lane.classList.add(styles.ScienceTree__nodes_dragging);
      }

      event.preventDefault();
      lane.scrollLeft = drag.scrollLeft - distance;
    };

    const handlePointerEnd = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;

      suppressClick = drag.moved;
      drag = null;
      lane.classList.remove(styles.ScienceTree__nodes_dragging);

      if (lane.hasPointerCapture(event.pointerId)) {
        lane.releasePointerCapture(event.pointerId);
      }
    };

    const handleClick = (event: MouseEvent) => {
      if (!suppressClick) return;

      event.preventDefault();
      event.stopPropagation();
      suppressClick = false;
    };

    const resizeObserver = new ResizeObserver(syncGrabState);
    resizeObserver.observe(lane);
    Array.from(lane.children).forEach((child) => resizeObserver.observe(child));
    syncGrabState();

    lane.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    lane.addEventListener('lostpointercapture', handlePointerEnd);
    lane.addEventListener('click', handleClick, true);

    return () => {
      resizeObserver.disconnect();
      lane.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      lane.removeEventListener('lostpointercapture', handlePointerEnd);
      lane.removeEventListener('click', handleClick, true);
    };
  }, []);

  return laneRef;
};

type ScienceLaneProps = {
  label: string;
  children: ReactNode;
};

const ScienceLane = ({ label, children }: ScienceLaneProps) => {
  const laneRef = useGrabScroll();

  return (
    <div
      ref={laneRef}
      className={styles.ScienceTree__nodes}
      tabIndex={0}
      aria-label={label}
    >
      {children}
    </div>
  );
};

type ScienceCardProps = {
  science: ScienceNode;
  activeStudy: ActiveScienceStudy | null;
  progress: number;
  completedLevel: number;
  nextLevel: ScienceLevel | null;
  requirementsCompleted: boolean;
  scienceTitlesById: Record<string, string>;
  onSelect: (scienceId: string) => void;
};

const ScienceCard = ({
  science,
  activeStudy,
  progress,
  completedLevel,
  nextLevel,
  requirementsCompleted,
  scienceTitlesById,
  onSelect,
}: ScienceCardProps) => {
  const isActive = activeStudy?.scienceId === science.id;
  const isMaxed = !nextLevel;
  const isLocked = !requirementsCompleted && !isMaxed;
  const isDisabled = isActive || isMaxed || isLocked;

  const visibleLevel = nextLevel ?? science.levels[science.levels.length - 1];
  const title =
    visibleLevel?.title ?? `${science.title} ${formatLevel(visibleLevel?.level ?? 1)}`;
  const description = visibleLevel?.description ?? science.description;
  const effects = visibleLevel?.effects ?? [];
  const mainEffects = effects.filter((effect) => !isDetailedEffect(effect));
  const detailedEffects = effects.filter(isDetailedEffect);
  const characteristicEffects = detailedEffects
    .filter((effect) => !effect.startsWith('Стоимость тренировки:'))
    .map(splitEffect);
  const costEffects = detailedEffects
    .filter((effect) => effect.startsWith('Стоимость тренировки:'))
    .map(splitEffect);
  const cost = visibleLevel?.cost ?? 0;
  const displayProgress = isMaxed ? cost : progress;
  const progressPercent = cost > 0 ? Math.min(100, (displayProgress / cost) * 100) : 0;

  const visibleRequirements =
    visibleLevel?.requires.filter(
      (requirement) =>
        requirement.scienceId !== science.id || requirement.level > completedLevel,
    ) ?? [];

  const formatRequirement = (scienceId: string, level: number) =>
    `${scienceTitlesById[scienceId] ?? 'Неизвестная технология'} ${formatLevel(level)}`;

  const stateLabel = isMaxed
    ? '✓ Максимальный уровень'
    : isActive
      ? 'Изучается'
      : isLocked
        ? 'Закрыто'
        : 'Доступно';

  return (
    <article
      className={[
        styles.ScienceTree__node,
        isActive ? styles.ScienceTree__node_active : '',
        isMaxed ? styles.ScienceTree__node_maxed : '',
        isLocked ? styles.ScienceTree__node_locked : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className={styles.ScienceTree__nodeStatus}>{stateLabel}</div>

      <div className={styles.ScienceTree__nodeTop}>
        <h4>{title}</h4>
        <strong className={styles.ScienceTree__cost}>
          <Coins size={14} aria-hidden="true" />
          {formatNumber(cost)}
        </strong>
      </div>

      <p>{description}</p>

      {(mainEffects.length > 0 || detailedEffects.length > 0) && (
        <div className={styles.ScienceTree__effects}>
          {mainEffects.map((effect) => (
            <span key={effect}>{effect}</span>
          ))}
          {detailedEffects.length > 0 && (
            <Tooltip
              content={
                <div className={styles.ScienceTree__effectsTooltip}>
                  {characteristicEffects.length > 0 && (
                    <section className={styles.ScienceTree__tooltipSection}>
                      <strong>Характеристики</strong>
                      <div className={styles.ScienceTree__tooltipStats}>
                        {characteristicEffects.map((effect) => (
                          <div key={effect.label}>
                            <span>{effect.label}</span>
                            <b>{effect.value}</b>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {costEffects.length > 0 && (
                    <section className={styles.ScienceTree__tooltipSection}>
                      <strong>Стоимость</strong>
                      {costEffects.map((effect) => (
                        <div
                          className={styles.ScienceTree__tooltipCost}
                          key={effect.label}
                        >
                          <span>Тренировка</span>
                          <b>{effect.value}</b>
                        </div>
                      ))}
                    </section>
                  )}
                </div>
              }
              preferredPlacement="bottom"
              maxWidth={340}
              tooltipClassName={styles.ScienceTree__tooltip}
            >
              <Button type="default" className={styles.ScienceTree__effectsDetails}>
                Характеристики
              </Button>
            </Tooltip>
          )}
        </div>
      )}

      {!isMaxed && visibleRequirements.length > 0 && (
        <div className={styles.ScienceTree__requires}>
          <LockKeyhole size={13} aria-hidden="true" />
          Требуется:{' '}
          {visibleRequirements
            .map((requirement) =>
              formatRequirement(requirement.scienceId, requirement.level),
            )
            .join(', ')}
        </div>
      )}

      <div className={styles.ScienceTree__nodeBottom}>
        <div className={styles.ScienceTree__nodeProgressText}>
          Ур. {completedLevel > 0 ? formatLevel(completedLevel) : '0'}
          {nextLevel ? ` → ${formatLevel(nextLevel.level)}` : ''}:{' '}
          {formatNumber(displayProgress)}/{formatNumber(cost)}
        </div>

        <div className={styles.ScienceTree__nodeProgressBar}>
          <span style={{ width: `${progressPercent}%` }} />
        </div>

        <Button
          type="default"
          className={styles.ScienceTree__select}
          disabled={isDisabled}
          onClick={() => onSelect(science.id)}
          title={
            isLocked && visibleRequirements.length > 0
              ? `Требует: ${visibleRequirements
                  .map((requirement) =>
                    formatRequirement(requirement.scienceId, requirement.level),
                  )
                  .join(', ')}`
              : undefined
          }
        >
          {isMaxed
            ? 'Изучено'
            : isActive
              ? 'В процессе'
              : isLocked
                ? 'Недоступно'
                : 'Изучать'}
        </Button>
      </div>
    </article>
  );
};

const ScienceTree = () => {
  const {
    scienceTree,
    sciencePerHour,
    activeStudy,
    progressByScienceId,
    completedScienceLevels,
    selectScience,
  } = useScience();

  const progress = activeStudy
    ? Math.min(100, (activeStudy.progress / activeStudy.required) * 100)
    : 0;
  const scienceTitlesById = useMemo(
    () =>
      Object.fromEntries(
        scienceTree.flatMap((branch) =>
          branch.sciences.map((science) => [science.id, science.title]),
        ),
      ),
    [scienceTree],
  );

  return (
    <div className={styles.ScienceTree} data-modal-scroll="inner">
      <div className={styles.ScienceTree__current}>
        <div className={styles.ScienceTree__speedCard}>
          <span>Скорость изучения</span>
          <strong>{formatNumber(sciencePerHour)} / час</strong>
        </div>

        <div className={styles.ScienceTree__studyCard}>
          <span>Изучается</span>
          <strong>{activeStudy?.title ?? 'Не выбрана'}</strong>
        </div>

        <div className={styles.ScienceTree__finishCard}>
          <span>Завершение</span>
          <strong>{formatDateTime(activeStudy?.finishAt ?? null)}</strong>
        </div>

        <div
          className={styles.ScienceTree__progress}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className={styles.ScienceTree__branches}>
        {scienceTree.map((branch) => {
          const BranchIcon = BRANCH_ICONS[branch.id] ?? BookOpen;

          return (
            <section className={styles.ScienceTree__branch} key={branch.id}>
              <div className={styles.ScienceTree__branchHead}>
                <div className={styles.ScienceTree__branchIcon}>
                  <BranchIcon size={22} aria-hidden="true" />
                </div>
                <h3>{branch.title}</h3>
                <p>{branch.description}</p>
                <span>{branch.sciences.length} технологий</span>
              </div>

              <ScienceLane label={branch.title}>
                {branch.sciences.map((science) => {
                  const completedLevel = completedScienceLevels[science.id] ?? 0;
                  const nextLevel =
                    science.levels.find(
                      (level) => level.level === completedLevel + 1,
                    ) ?? null;

                  const requirementsCompleted = nextLevel
                    ? nextLevel.requires.every(
                        (requirement) =>
                          (completedScienceLevels[requirement.scienceId] ?? 0) >=
                          requirement.level,
                      )
                    : true;

                  const scienceProgress = nextLevel
                    ? (progressByScienceId[
                        getProgressKey(science.id, nextLevel.level)
                      ] ?? 0)
                    : 0;

                  return (
                    <ScienceCard
                      key={science.id}
                      science={science}
                      activeStudy={activeStudy}
                      progress={scienceProgress}
                      completedLevel={completedLevel}
                      nextLevel={nextLevel}
                      requirementsCompleted={requirementsCompleted}
                      scienceTitlesById={scienceTitlesById}
                      onSelect={selectScience}
                    />
                  );
                })}
              </ScienceLane>
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default ScienceTree;

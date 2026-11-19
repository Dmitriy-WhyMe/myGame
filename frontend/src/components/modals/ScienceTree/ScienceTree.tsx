import { useScience } from '@/store/useScienceStore';
import { ActiveScienceStudy, ScienceLevel, ScienceNode } from '@/types/ScienceTypes';
import Tooltip from '@/components/ui/Tooltip/Tooltip';
import { Button } from '@/components/ui/button/Button';
import styles from './ScienceTree.module.sass';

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

const dragScroll = (event: React.MouseEvent<HTMLDivElement>) => {
  const target = event.target as HTMLElement;

  if (target.closest('button')) {
    return;
  }

  const slider = event.currentTarget;

  let isDown = true;
  let animationFrame = 0;

  const startX = event.pageX;
  const startScrollLeft = slider.scrollLeft;

  slider.classList.add(styles.ScienceTree__nodes_dragging);

  const onMouseMove = (moveEvent: MouseEvent) => {
    if (!isDown) return;

    moveEvent.preventDefault();

    const walk = (moveEvent.pageX - startX) * 1.15;

    cancelAnimationFrame(animationFrame);

    animationFrame = requestAnimationFrame(() => {
      slider.scrollLeft = startScrollLeft - walk;
    });
  };

  const onMouseUp = () => {
    isDown = false;

    cancelAnimationFrame(animationFrame);

    slider.classList.remove(styles.ScienceTree__nodes_dragging);

    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
  };

  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mouseup', onMouseUp);
};

type ScienceCardProps = {
  science: ScienceNode;
  activeStudy: ActiveScienceStudy | null;
  progress: number;
  completedLevel: number;
  nextLevel: ScienceLevel | null;
  requirementsCompleted: boolean;
  onSelect: (scienceId: string) => void;
};

const ScienceCard = ({
  science,
  activeStudy,
  progress,
  completedLevel,
  nextLevel,
  requirementsCompleted,
  onSelect,
}: ScienceCardProps) => {
  const isActive = activeStudy?.scienceId === science.id;
  const isMaxed = !nextLevel;
  const isDisabled = isActive || isMaxed || !requirementsCompleted;

  const visibleLevel = nextLevel ?? science.levels[science.levels.length - 1];
  const title =
    visibleLevel?.title ?? `${science.title} ${formatLevel(visibleLevel?.level ?? 1)}`;
  const description = visibleLevel?.description ?? science.description;
  const effects = visibleLevel?.effects ?? [];
  const mainEffects = effects.filter((effect) => !isDetailedEffect(effect));
  const detailedEffects = effects.filter(isDetailedEffect);
  const cost = visibleLevel?.cost ?? 0;
  const displayProgress = isMaxed ? cost : progress;
  const progressPercent = cost > 0 ? Math.min(100, (displayProgress / cost) * 100) : 0;

  const visibleRequirements =
    visibleLevel?.requires.filter(
      (requirement) =>
        requirement.scienceId !== science.id || requirement.level > completedLevel,
    ) ?? [];

  return (
    <article
      className={[
        styles.ScienceTree__node,
        isActive ? styles.ScienceTree__node_active : '',
        isMaxed ? styles.ScienceTree__node_maxed : '',
        !requirementsCompleted && !isMaxed ? styles.ScienceTree__node_locked : '',
      ].join(' ')}
    >
      <div className={styles.ScienceTree__nodeStatus}>
        {isMaxed && <span className={styles.ScienceTree__completedBadge}>Макс.</span>}
        {isActive && !isMaxed && (
          <span className={styles.ScienceTree__activeBadge}>Изучается</span>
        )}
        {!requirementsCompleted && !isMaxed && (
          <span className={styles.ScienceTree__lockedBadge}>Закрыто</span>
        )}
      </div>

      <div className={styles.ScienceTree__nodeTop}>
        <h4>{title}</h4>
        <strong>{formatNumber(cost)}</strong>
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
                  {detailedEffects.map((effect) => (
                    <p key={effect}>{effect}</p>
                  ))}
                </div>
              }
              preferredPlacement="bottom"
              maxWidth={280}
            >
              <Button
                type="default"
                className={styles.ScienceTree__effectsDetails}
              >
                Характеристики
              </Button>
            </Tooltip>
          )}
        </div>
      )}

      {!isMaxed && visibleRequirements.length > 0 && (
        <div className={styles.ScienceTree__requires}>
          Требует:{' '}
          {visibleRequirements
            .map((requirement) => `${requirement.scienceId} ${requirement.level}`)
            .join(', ')}
        </div>
      )}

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
          !requirementsCompleted && visibleRequirements.length > 0
            ? `Требует: ${visibleRequirements
                .map((requirement) => `${requirement.scienceId} ${requirement.level}`)
                .join(', ')}`
            : undefined
        }
      >
        {isMaxed
          ? 'Изучено'
          : isActive
            ? 'В процессе'
            : !requirementsCompleted
              ? 'Недоступно'
              : 'Изучать'}
      </Button>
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

  return (
    <div className={styles.ScienceTree}>
      <div className={styles.ScienceTree__header}>
        <div>
          <h2>Дерево науки</h2>
          <p>Выберите технологию для развития поселения</p>
        </div>
      </div>

      <div className={styles.ScienceTree__current}>
        <div className={styles.ScienceTree__currentMain}>
          <div className={styles.ScienceTree__speedCard}>
            <span>Скорость изучения</span>
            <strong>{formatNumber(sciencePerHour)}/час</strong>
          </div>

          <div className={styles.ScienceTree__studyCard}>
            <span>Изучается</span>
            <strong>{activeStudy?.title ?? 'Не выбрана'}</strong>
          </div>

          <div className={styles.ScienceTree__finishCard}>
            <span>Завершение</span>
            <strong>{formatDateTime(activeStudy?.finishAt ?? null)}</strong>
          </div>
        </div>

        <div className={styles.ScienceTree__progress}>
          <span style={{ width: `${progress}%` }} />
          <strong>
            {formatNumber(activeStudy?.progress ?? 0)}/
            {formatNumber(activeStudy?.required ?? 0)}
          </strong>
        </div>
      </div>

      <div className={styles.ScienceTree__branches}>
        {scienceTree.map((branch) => (
          <section className={styles.ScienceTree__branch} key={branch.id}>
            <div className={styles.ScienceTree__branchHead}>
              <div>
                <h3>{branch.title}</h3>
                <p>{branch.description}</p>
              </div>
              <span>{branch.sciences.length}</span>
            </div>

            <div className={styles.ScienceTree__nodes} onMouseDown={dragScroll}>
              {branch.sciences.map((science) => {
                const completedLevel = completedScienceLevels[science.id] ?? 0;
                const nextLevel =
                  science.levels.find((level) => level.level === completedLevel + 1) ??
                  null;

                const requirementsCompleted = nextLevel
                  ? nextLevel.requires.every(
                      (requirement) =>
                        (completedScienceLevels[requirement.scienceId] ?? 0) >=
                        requirement.level,
                    )
                  : true;

                const progress = nextLevel
                  ? (progressByScienceId[getProgressKey(science.id, nextLevel.level)] ??
                    0)
                  : 0;

                return (
                  <ScienceCard
                    key={science.id}
                    science={science}
                    activeStudy={activeStudy}
                    progress={progress}
                    completedLevel={completedLevel}
                    nextLevel={nextLevel}
                    requirementsCompleted={requirementsCompleted}
                    onSelect={selectScience}
                  />
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};

export default ScienceTree;

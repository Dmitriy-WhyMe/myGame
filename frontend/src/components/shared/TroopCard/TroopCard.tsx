import type { ReactNode } from 'react';
import clsx from 'clsx';
import styles from './TroopCard.module.sass';

import { getTroopPresentation } from './troopPresentation';

export type TroopCardVariant = 'panel' | 'compact' | 'large' | 'horizontal';

export interface TroopCardProps {
  type: string;
  title?: string;
  imageUrl?: string;
  count?: number | string;
  variant?: TroopCardVariant;
  stats?: ReactNode;
  controls?: ReactNode;
  showTitle?: boolean;
  empty?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  nativeTitle?: boolean;
  tabIndex?: number;
  className?: string;
}

export default function TroopCard({
  type, title, imageUrl, count, variant = 'large', stats, controls,
  showTitle = false, empty = false, disabled = false,
  ariaLabel, nativeTitle = false, tabIndex, className,
}: TroopCardProps) {
  const presentation = getTroopPresentation(type);
  const label = title ?? presentation?.title ?? (type || 'Неизвестный юнит');
  const portrait = imageUrl ?? presentation?.imageUrl;
  const accessibleName = ariaLabel ?? (count === undefined ? label : `${label}: ${count}`);

  const portraitNode = portrait ? <img src={portrait} alt="" decoding="async" className={styles.portrait} />
    : <span className={styles.unknown} aria-hidden="true">?</span>;
  const countNode = count !== undefined && <div className={styles.counter}>
    <span className={styles.count} data-length={String(count).length > 12 ? 'huge' : String(count).length > 8 ? 'very-long' : String(count).length > 4 ? 'long' : undefined}>{count}</span>
  </div>;
  const commonAttributes = {
    role: 'group',
    'aria-label': accessibleName,
    'aria-disabled': disabled || undefined,
    title: nativeTitle ? accessibleName : undefined,
    tabIndex,
    'data-troop-type': type,
    'data-empty': empty || undefined,
  };

  // Keep the HUD slot's original direct grid children and sizing; nested flex boxes
  // introduce intrinsic image widths and break the five equally-sized HUD columns.
  if (variant === 'panel' && stats == null && controls == null && !showTitle) {
    return <div {...commonAttributes} className={clsx(styles.card, styles.visual, styles.panel, empty && styles.empty, className)}>
      {portraitNode}
      {countNode}
    </div>;
  }

  return (
    <div {...commonAttributes} className={clsx(styles.card, styles[variant], className)}>
      <div className={clsx(styles.visual, empty && styles.empty)}>
        <div className={styles.main}>
          {portraitNode}
          {stats != null && <div className={styles.stats}>{stats}</div>}
        </div>
        {countNode}
      </div>
      {showTitle && <span className={styles.title}>{label}</span>}
      {controls != null && <div className={styles.controls}>{controls}</div>}
    </div>
  );
}

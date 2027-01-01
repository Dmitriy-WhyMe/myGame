import { useEffect, useState, type ReactNode } from 'react';
import styles from './Accordion.module.sass';

export interface AccordionItem {
  id: string;
  title: ReactNode | ((open: boolean) => ReactNode);
  expandable?: boolean;
  /** Optional independent action, rendered beside (not inside) the summary. */
  trailing?: ReactNode;
  meta?: ReactNode;
  content: ReactNode;
}

interface AccordionProps {
  items: readonly AccordionItem[];
  ariaLabel?: string;
  variant?: 'default' | 'table';
}

/** Exclusive, initially collapsed accordion; stable item ids key both DOM and selection. */
export default function Accordion({ items, ariaLabel, variant = 'default' }: AccordionProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const openItemExists = openId !== null && items.some(item => item.id === openId && item.expandable !== false);

  useEffect(() => {
    if (openId !== null && !openItemExists) setOpenId(null);
  }, [openId, openItemExists]);

  return (
    <ul className={styles.list} data-variant={variant} aria-label={ariaLabel}>
      {items.map(item => {
        const open = openId === item.id;
        const title = typeof item.title === 'function' ? item.title(open) : item.title;
        if (item.expandable === false) {
          return <li key={item.id} className={styles.staticItem}>{title}</li>;
        }
        return (
          <li key={item.id} className={item.trailing != null ? styles.withTrailing : undefined}>
            <details className={styles.item} open={open}>
              <summary onClick={event => {
                // A summary is natively focusable and activates with Enter/Space.
                // Keep its open attribute controlled instead of also letting the browser toggle it.
                event.preventDefault();
                setOpenId(current => current === item.id ? null : item.id);
              }}>
                <span>{title}</span>
                {item.meta !== undefined && <span className={styles.meta}>{item.meta}</span>}
              </summary>
              {open && item.content}
            </details>
            {item.trailing}
          </li>
        );
      })}
    </ul>
  );
}

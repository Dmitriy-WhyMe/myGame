import { useEffect, useState, type ReactNode } from 'react';
import styles from './Accordion.module.sass';

export interface AccordionItem {
  id: string;
  title: ReactNode;
  meta?: ReactNode;
  content: ReactNode;
}

interface AccordionProps {
  items: readonly AccordionItem[];
  ariaLabel?: string;
}

/** Exclusive, initially collapsed accordion; stable item ids key both DOM and selection. */
export default function Accordion({ items, ariaLabel }: AccordionProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const openItemExists = openId !== null && items.some(item => item.id === openId);

  useEffect(() => {
    if (openId !== null && !openItemExists) setOpenId(null);
  }, [openId, openItemExists]);

  return (
    <ul className={styles.list} aria-label={ariaLabel}>
      {items.map(item => {
        const open = openId === item.id;
        return (
          <li key={item.id}>
            <details className={styles.item} open={open}>
              <summary onClick={event => {
                // A summary is natively focusable and activates with Enter/Space.
                // Keep its open attribute controlled instead of also letting the browser toggle it.
                event.preventDefault();
                setOpenId(current => current === item.id ? null : item.id);
              }}>
                <span>{item.title}</span>
                {item.meta !== undefined && <span className={styles.meta}>{item.meta}</span>}
              </summary>
              {open && item.content}
            </details>
          </li>
        );
      })}
    </ul>
  );
}

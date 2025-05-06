import { HtmlHTMLAttributes, ReactNode } from 'react';
import cn from 'clsx';

import styles from './Button.module.sass';

interface Props extends HtmlHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  disabled?: boolean;
  type?: 'default' | 'small';
}

export function Button({ children, disabled, type, ...rest }: Props) {
  return (
    <button
      className={cn(styles.button, rest.className, type === 'small' && styles.small)}
      disabled={disabled}
      {...rest}
    >
      {children}
    </button>
  );
}

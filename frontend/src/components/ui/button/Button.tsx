import { HtmlHTMLAttributes, ReactNode } from 'react';
import cn from 'clsx';

import styles from './Button.module.sass';

interface Props extends HtmlHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  disabled?: boolean;
  type?: 'default' | 'small';
  tone?: 'default' | 'success';
}

export function Button({ children, disabled, type, tone = 'default', className, ...rest }: Props) {
  return (
    <button
      className={cn(
        styles.button,
        className,
        type === 'small' && styles.small,
        tone === 'success' && styles.success,
      )}
      {...rest}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

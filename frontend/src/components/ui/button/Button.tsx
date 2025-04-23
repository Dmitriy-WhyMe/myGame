import { HtmlHTMLAttributes, ReactNode } from 'react';
import cn from 'clsx';

import styles from './Button.module.sass';

interface Props extends HtmlHTMLAttributes<HTMLButtonElement> {
	children: ReactNode;
	disabled?: boolean;
}

export function Button({ children, disabled, ...rest }: Props) {
	return (
		<button
			className={cn(styles, rest.className)}
			disabled={disabled}
			{...rest}
		>
			{children}
		</button>
	);
}

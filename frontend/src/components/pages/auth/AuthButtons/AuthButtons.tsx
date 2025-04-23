'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button/Button';
import { useKindeAuth } from '@kinde-oss/kinde-auth-react';

const AuthButtons = () => {
	const [isLoading] = useState(false);
	const { login, register } = useKindeAuth();

	return (
		<div>
			<Button disabled={isLoading} onClick={() => register({ lang: 'ru' })}>
				Sign up
			</Button>
			<Button disabled={isLoading} onClick={() => login({ lang: 'ru' })}>
				Login
			</Button>
		</div>
	);
};

export default AuthButtons;

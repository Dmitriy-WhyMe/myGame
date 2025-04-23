'use client';

import { useKindeAuth } from '@kinde-oss/kinde-auth-react';
import { Navigate } from 'react-router-dom';

import AuthButtons from './AuthButtons/AuthButtons';

const Page = () => {
	const { isAuthenticated } = useKindeAuth();
	if (isAuthenticated) return <Navigate to='/' />;

	return (
		<div>
			<h1>Auth page</h1>
			<AuthButtons />
		</div>
	);
};

export default Page;

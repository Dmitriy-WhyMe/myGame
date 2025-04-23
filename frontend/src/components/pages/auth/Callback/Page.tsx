//Добавить выбор расы на этом этапе

'use client';

import { checkAuthStatus } from '@/actions/auth.actions';
import { useKindeAuth } from '@kinde-oss/kinde-auth-react';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';

const Page = () => {
	const { user } = useKindeAuth();
	const { data } = useQuery({
		queryKey: ['authCheck', user],
		queryFn: () => user && checkAuthStatus(user),
		enabled: !!user,
	});

	if (data?.success) {
		return <Navigate to='/' />;
	}

	return (
		<div>
			<h3>Redirecting...</h3>
			<p>Please wait</p>
		</div>
	);
};

export default Page;

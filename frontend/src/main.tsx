import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { KindeProvider } from '@kinde-oss/kinde-auth-react';
import App from './App.tsx';
import Auth from '@/components/pages/auth/Page.tsx';
import Callback from '@/components/pages/auth/Callback/Page.tsx';
import TanStackProvider from './components/providers/TanStackProvider.tsx';

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<KindeProvider
			clientId={import.meta.env.VITE_KINDE_CLIENT_ID}
			domain={import.meta.env.VITE_KINDE_DOMAIN}
			logoutUri={import.meta.env.VITE_KINDE_LOGOUT_URL}
			redirectUri={import.meta.env.VITE_KINDE_REDIRECT_URL}
		>
			<TanStackProvider>
				<BrowserRouter>
					<Routes>
						<Route path='/' element={<App />} />
						<Route path='/auth' element={<Auth />} />
						<Route path='/callback' element={<Callback />} />
					</Routes>
				</BrowserRouter>
			</TanStackProvider>
		</KindeProvider>
	</StrictMode>
);

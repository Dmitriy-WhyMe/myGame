import React from 'react';
import FullScreenLayout from './FullScreenLayout';
import AdvancedLayout from './AdvancedLayout';

import '@/SASS/style.sass';

export interface LayoutProps {
	children: React.ReactNode;
	type?: 'FullScreen' | 'Advanced';
}

const MainLayout: React.FC<LayoutProps> = ({ children, type }) => {
	return type === 'FullScreen' ? (
		<FullScreenLayout children={children} />
	) : (
		<AdvancedLayout children={children} />
	);
};

export default MainLayout;

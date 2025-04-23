import Footer from './footer/Footer';
import Header from './header/Header';
import { LayoutProps } from './MainLayout';

const AdvancedLayout: React.FC<LayoutProps> = ({ children }) => {
	return (
		<>
			<Header />
			{children}
			<Footer />
		</>
	);
};

export default AdvancedLayout;

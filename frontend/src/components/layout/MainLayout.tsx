import FullScreenLayout from './FullScreenLayout';
import AdvancedLayout from './AdvancedLayout';

import '@/SASS/style.sass';

type LayoutProps = {
  children: React.ReactNode;
  type?: 'FullScreen' | 'Advanced';
  page?: 'Map';
};

const MainLayout = ({ children, type, page }: LayoutProps) => {
  return type === 'FullScreen' ? (
    <FullScreenLayout children={children} />
  ) : (
    <AdvancedLayout children={children} page={page} />
  );
};

export default MainLayout;

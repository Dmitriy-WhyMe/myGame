import Footer from './footer/Footer';
import Header from './header/Header';
import Modal from '@/components/ui/Modal/Modal';
import CircularMenu from '@/components/ui/CircularMenu/CircularMenu';

type AdvancedLayoutProps = {
  children: React.ReactNode;
  type?: 'FullScreen' | 'Advanced';
  page?: 'Map';
};

const AdvancedLayout = ({ children, page }: AdvancedLayoutProps) => {
  return (
    <>
      {page !== 'Map' && <Header />}
      {children}
      <Footer page={page} />
      <Modal />
      <CircularMenu />
    </>
  );
};

export default AdvancedLayout;

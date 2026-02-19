import Footer from './footer/Footer';
import Header from './header/Header';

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
    </>
  );
};

export default AdvancedLayout;

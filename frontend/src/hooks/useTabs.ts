import { useState } from 'react';

type UseTabsReturnType = {
  activeTab: string;
  setActiveTab: (tab: string) => void;
};

const useTabs = (initialTab: string): UseTabsReturnType => {
  const [activeTab, setActiveTab] = useState(initialTab);

  const changeTab = (tab: string) => {
    setActiveTab(tab);
  };

  return { activeTab, setActiveTab: changeTab };
};

export default useTabs;

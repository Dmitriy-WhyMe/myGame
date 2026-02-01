import { useState } from 'react';

type TabValue = string | number;

const useTabs = <T extends TabValue>(defaultTab: T) => {
  const [activeTab, setActiveTab] = useState<T>(defaultTab);

  return {
    activeTab,
    setActiveTab,
  };
};

export default useTabs;

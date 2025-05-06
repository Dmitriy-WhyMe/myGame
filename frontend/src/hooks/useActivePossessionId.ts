import useAllPossessionsStore from '@/store/useAllPossessionsStore';

export const useActivePossessionId = (): number => {
  const { getActivePossession } = useAllPossessionsStore();
  const activePossession = getActivePossession();
  return activePossession ? activePossession.id : 1;
};

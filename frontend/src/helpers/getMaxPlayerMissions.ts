const BASE_MAX_PLAYER_MISSIONS = 10;
const MISSIONS_PER_SCIENCE_LEVEL = 5;
const MAX_SCIENCE_LEVEL = 7;

export const MISSION_CAPACITY_SCIENCE_ID = 'special-mission-capacity';

export const getMaxPlayerMissions = (
  completedScienceLevels: Record<string, number>,
): number => {
  const rawLevel = completedScienceLevels[MISSION_CAPACITY_SCIENCE_ID] ?? 0;
  const completedLevel = Math.max(
    0,
    Math.min(MAX_SCIENCE_LEVEL, Math.floor(rawLevel)),
  );

  return BASE_MAX_PLAYER_MISSIONS + completedLevel * MISSIONS_PER_SCIENCE_LEVEL;
};

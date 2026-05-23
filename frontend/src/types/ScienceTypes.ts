export interface ScienceState {
  productionPerHour: number;
  activeStudy: ActiveScienceStudy | null;
  progressByScienceId: Record<string, number>;
  completedScienceLevels: Record<string, number>;
}

export interface ActiveScienceStudy {
  scienceId: string;
  level: number;
  title: string;
  progress: number;
  required: number;
  startedAt: number;
  finishAt: number | null;
}

export interface ScienceNode {
  id: string;
  title: string;
  description: string;
  levels: ScienceLevel[];
}

export interface ScienceLevel {
  level: number;
  title?: string;
  description?: string;
  cost: number;
  requires: ScienceRequirement[];
  effects: string[];
}

export interface ScienceRequirement {
  scienceId: string;
  level: number;
}

export interface ScienceBranch {
  id: string;
  title: string;
  description: string;
  sciences: ScienceNode[];
}

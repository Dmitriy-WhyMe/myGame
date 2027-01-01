export type BattleReport = {
  id: string;
  title: string;
  text: string;
  createdAt: number; // Unix milliseconds
};

export class InboxAuthenticationError extends Error {}

async function getReports(category: 'research' | 'battle', signal: AbortSignal): Promise<BattleReport[]> {
  const response = await fetch('/api/inbox/reports/' + category, { credentials: 'include', signal });
  if (response.status === 401) throw new InboxAuthenticationError('Для просмотра отчётов нужно один раз заново войти в игру.');
  if (!response.ok) throw new Error('Не удалось загрузить отчёты. Попробуйте ещё раз.');
  const result = await response.json() as { reports: BattleReport[] };
  if (!Array.isArray(result.reports)) throw new Error('Сервис вернул некорректный список отчётов.');
  return result.reports;
}

export const getBattleReports = (signal: AbortSignal) => getReports('battle', signal);
export const getResearchReports = (signal: AbortSignal) => getReports('research', signal);

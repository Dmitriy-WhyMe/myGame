export type BattleReport = {
  id: string;
  title: string;
  text: string;
  createdAt: number; // Unix milliseconds
};

export type ReportCategory = 'research' | 'battle';
export type ResearchFilter = 'found' | `${number}`;
export type BattleFilter = 'monster' | 'player';
export type ReportFilter = ResearchFilter | BattleFilter;
export type ReportsSnapshot = { rows: BattleReport[]; levels?: number[] };
export type DeleteReportsSelection = { ids: string[] } | { all: true };
export class InboxAuthenticationError extends Error {}

function readRows(result: unknown): BattleReport[] {
  const rows = result && typeof result === 'object' && 'reports' in result ? result.reports : undefined;
  if (!Array.isArray(rows) || !rows.every(row => row && typeof row.id === 'string'
    && typeof row.title === 'string' && typeof row.text === 'string'
    && typeof row.createdAt === 'number' && Number.isFinite(new Date(row.createdAt).getTime()))) {
    throw new Error('Сервис вернул некорректный список отчётов.');
  }
  return rows;
}

function checkAuth(response: Response) {
  if (response.status === 401) throw new InboxAuthenticationError('Для работы с отчётами нужно заново войти в игру.');
}

export async function getReports(category: ReportCategory, signal: AbortSignal, filter: ReportFilter | null = null): Promise<ReportsSnapshot> {
  if (filter !== null && (category === 'battle' ? filter !== 'monster' && filter !== 'player' : filter !== 'found' && !/^[1-9]\d*$/.test(filter))) {
    throw new Error('Некорректный фильтр отчётов.');
  }
  const query = filter === null ? '' : (category === 'research' ? '?level=' : '?type=') + encodeURIComponent(filter);
  const response = await fetch('/api/inbox/reports/' + category + query, { credentials: 'include', signal });
  checkAuth(response);
  if (!response.ok) throw new Error('Не удалось загрузить отчёты. Попробуйте ещё раз.');
  const result = await response.json();
  if ((filter !== null || result.filter !== undefined) && result.filter !== filter) {
      throw new Error("\u0421\u0435\u0440\u0432\u0435\u0440 \u0432\u0435\u0440\u043d\u0443\u043b \u043e\u0442\u0447\u0451\u0442\u044b \u0434\u043b\u044f \u0434\u0440\u0443\u0433\u043e\u0433\u043e \u0444\u0438\u043b\u044c\u0442\u0440\u0430.");
  }
  if (category === 'research') {
    const levels = result.levels;
    if (levels !== undefined && (!Array.isArray(levels) || !levels.every(n => Number.isSafeInteger(n) && n > 0))) {
      throw new Error("\u0421\u0435\u0440\u0432\u0435\u0440 \u0432\u0435\u0440\u043d\u0443\u043b \u043d\u0435\u043a\u043e\u0440\u0440\u0435\u043a\u0442\u043d\u044b\u0435 \u0443\u0440\u043e\u0432\u043d\u0438.");
    }
    if (filter !== null && levels === undefined) throw new Error("\u0424\u0438\u043b\u044c\u0442\u0440 \u043e\u0442\u0447\u0451\u0442\u043e\u0432 \u043f\u043e\u043a\u0430 \u043d\u0435\u0434\u043e\u0441\u0442\u0443\u043f\u0435\u043d.");
    return { rows: readRows(result), levels: levels === undefined ? undefined : [...new Set<number>(levels)].sort((a, b) => a - b) };
  }
  return { rows: readRows(result) };
}

export async function deleteReports(category: ReportCategory, selection: DeleteReportsSelection, signal: AbortSignal) {
  const response = await fetch('/api/inbox/reports/' + category + '/delete', {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(selection), signal,
  });
  checkAuth(response);
  if (!response.ok) throw new Error('Удаление не подтверждено. Проверьте подключение и попробуйте ещё раз.');
  const result = await response.json();
  if (!Number.isSafeInteger(result?.deleted) || result.deleted < 0) throw new Error('Сервис не подтвердил удаление.');
  return readRows(result);
}

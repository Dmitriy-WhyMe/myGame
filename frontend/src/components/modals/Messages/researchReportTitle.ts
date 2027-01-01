import type { BattleReport } from './inbox';

/** Use the discovery snapshot, not the current (possibly changed) map. */
export function getResearchReportTitle(report: Pick<BattleReport, 'title' | 'text'>): string {
  const match = /^Обнаружено владение монстров · ([1-9]\d*-[1-9]\d*-[1-9]\d*)$/.exec(report.title);
  if (!match || match[0] !== report.title) return report.title;

  const cell = match[1];
  const lines = report.text.split(/\r?\n/);
  if (lines.length !== 3 && lines.length !== 4) return report.title;
  if (lines[0] !== 'Ячейка: ' + cell || !/^Откуда: [1-9]\d*-[1-9]\d*-[1-9]\d*$/.test(lines[1])) {
    return report.title;
  }
  if (lines.length === 4 && !/^Местность: (Лес|Пустыня|Горы|Мёртвые земли)$/.test(lines[2])) {
    return report.title;
  }

  const details = lines[lines.length - 1];
  const level = /^(?!Местность: |Ячейка: |Откуда: |Исследование не завершено\.|Владений монстров не обнаружено\.)(\S.*) · уровень ([1-9]\d*)$/.exec(details);
  if (!level || level[1].includes(' · уровень ') || !Number.isSafeInteger(Number(level[2]))) return report.title;
  return 'Обнаружено владение монстров [' + level[2] + ' ур.] · ' + cell;
}

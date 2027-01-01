import type { ParsedBattleReport } from './parseBattleReport';

type SideLabel = { text: string; own: boolean };
type Location = { title: string; cell: string; display: string };

function location(raw?: string): Location | undefined {
  if (!raw) return;
  const display = raw.trim();
  // Existing reports use "Название (x-y-index)". Also recognize coordinates
  // in brackets, as displayed on the map. A level like [1] is not a cell.
  const match = /^(.*?)\s*(?:\((\d+-\d+-\d+)\)|\[(\d+-\d+-\d+)\])$/u.exec(display);
  if (!match) return;
  const title = match[1].trim();
  if (!title) return;
  return { title, cell: match[2] ?? match[3], display };
}

function label(value: Location | undefined, own: boolean, generic: string): SideLabel {
  if (!value) return { text: generic, own: false };
  return {
    text: `${own ? 'Ваши войска' : 'Войска'} из владения ${value.display}`,
    own,
  };
}

export function getReportSideLabels(
  report: ParsedBattleReport,
  ownCells: readonly string[],
): { attackers: SideLabel; defenders: SideLabel } {
  const from = location(report.from);
  const target = location(report.target);
  const cells = new Set(ownCells);
  const fromOwn = !!from && cells.has(from.cell);
  const targetOwn = !!target && cells.has(target.cell);
  const ambiguous = !!from && !!target && from.cell === target.cell || fromOwn && targetOwn;

  // GameService formats monsters as "Логово [level]" and sends reports
  // only to the attacking player. If the target is currently owned by this
  // player, do not assume a monster from its possibly user-chosen title.
  const monster = !!target && !targetOwn && !ambiguous && (report.kind === 'monster' ||
    report.kind === undefined && /^Логово\s*\[\d+\]$/u.test(target.title));
  if (monster && target) {
    return {
      attackers: label(from, !!from, 'Атакующие'),
      defenders: { text: `Войска игрока Монстры из владения ${target.display}`, own: false },
    };
  }

  return {
    attackers: label(from, fromOwn && !ambiguous, 'Атакующие'),
    defenders: label(target, targetOwn && !ambiguous, 'Защитники'),
  };
}

import { Swords } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import type { BattleReport } from './inbox';
import { getReportSideLabels } from './reportSideLabels';
import { parseBattleReport, type BattleTroop, type BattleResource } from './parseBattleReport';
import goldIcon from '@/assets/uiComponent/icons/gold.png';
import woodIcon from '@/assets/uiComponent/icons/wood.png';
import oreIcon from '@/assets/uiComponent/icons/stone.png';
import styles from './BattleReportDetails.module.sass';

const unitImages: Record<string, string> = {
  warrior: '/assets/units/Воин-1-Раса.png',
  horseman: '/assets/units/Всадник-1-Раса.png',
  archer: '/assets/units/Лучник-1-Раса.png',
  flying: '/assets/units/Летающий-1-Раса.png',
  porter: '/assets/units/Носильщик-1-Раса.png',
  mage: '/assets/units/Маг-1-Раса.png',
  spy: '/assets/units/Шпион-1-Раса.png',
  explorer: '/assets/units/Исследователь-1-Раса.png',
};

const unitTitles: Record<string, string> = {
  warrior: 'Воины', horseman: 'Всадники', archer: 'Лучники',
  flying: 'Летающие', porter: 'Носильщики', mage: 'Маги',
  spy: 'Шпионы', explorer: 'Исследователи',
};

const resources: Record<string, { icon: string; title: string }> = {
  gold: { icon: goldIcon, title: 'Золото' },
  wood: { icon: woodIcon, title: 'Дерево' },
  ore: { icon: oreIcon, title: 'Руда' },
  stone: { icon: oreIcon, title: 'Камень' },
};

const format = new Intl.NumberFormat('ru-RU');

function lookup<T>(values: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : undefined;
}

function armyTotals(troops: BattleTroop[]) {
  return troops.reduce((acc, troop) => ({
    before: acc.before + troop.before,
    losses: acc.losses + troop.losses,
  }), { before: 0, losses: 0 });
}

function TroopCard({ troop }: { troop: BattleTroop }) {
  const title = lookup(unitTitles, troop.type) ?? troop.label;
  const image = lookup(unitImages, troop.type);
  const survivors = troop.before - troop.losses;
  const description = title + ': было ' + format.format(troop.before) +
    ', потери ' + format.format(troop.losses) + ', уцелело ' + format.format(survivors);

  return (
    <li className={styles.unit} aria-label={description} title={description}>
      <div className={styles.portrait}>
        {image ? <img src={image} alt="" loading="lazy" /> : <div className={styles.unknownUnit}>
          <span aria-hidden="true">?</span><strong>{title}</strong>
        </div>}
      </div>
      <dl className={styles.unitStats}>
        <div><dt>Было</dt><dd>{format.format(troop.before)}</dd></div>
        <div className={styles.loss}><dt>Потери</dt><dd>−{format.format(troop.losses)}</dd></div>
        <div className={styles.survived}><dt>Уцелело</dt><dd>{format.format(survivors)}</dd></div>
      </dl>
    </li>
  );
}

function Army({ title, troops, side }: { title: string; troops: BattleTroop[]; side: { text: string; own: boolean } }) {
  const totals = armyTotals(troops);
  return (
    <section className={styles.army}>
      <header className={styles.armyHeader}>
        <div className={styles.armyIdentity}>
          <h3>{title}</h3>
          <span className={side.own ? styles.ownBadge : styles.enemyBadge}>{side.text}</span>
        </div>
        <dl className={styles.armyTotals}>
          <div><dt>В начале:</dt><dd>{format.format(totals.before)}</dd></div>
          <div className={styles.loss}><dt>Потери:</dt><dd>{format.format(totals.losses)}</dd></div>
          <div className={styles.survived}><dt>Уцелело:</dt><dd>{format.format(totals.before - totals.losses)}</dd></div>
        </dl>
      </header>
      {troops.length ? <ul className={styles.units}>
        {troops.map((troop, index) => <TroopCard key={troop.type + ':' + index} troop={troop} />)}
      </ul> : <div className={styles.noUnits}>Войск нет</div>}
    </section>
  );
}
function Loot({ loot }: { loot: BattleResource[] }) {
  return (
    <section className={styles.loot}>
      <h3>Добыча</h3>
      {loot.length ? <ul className={styles.lootItems}>
        {loot.map((resource, index) => {
          const resourceInfo = lookup(resources, resource.type);
          return <li key={resource.type + ':' + index}>
            {resourceInfo && <img src={resourceInfo.icon} alt="" />}
            <div><span>{resourceInfo?.title ?? resource.label}</span><strong>{format.format(resource.count)}</strong></div>
          </li>;
        })}
      </ul> : <span>Нет добычи</span>}
    </section>
  );
}

function outcome(title: string) {
  if (title.startsWith('Победа:')) return { label: 'Победа', style: styles.victory };
  if (title.startsWith('Поражение:')) return { label: 'Поражение', style: styles.defeat };
  if (title.startsWith('Ничья:')) return { label: 'Ничья', style: styles.neutral };
  if (title.startsWith('Бой не состоялся:')) return { label: 'Бой не состоялся', style: styles.neutral };
  return null;
}

export default function BattleReportDetails({ report }: { report: BattleReport }) {
  const possessions = useAuthStore(state => state.profile?.possessions);
  const parsed = parseBattleReport(report.text);
  if (!parsed) return <div className={styles.details}><p className={styles.raw}>{report.text}</p></div>;
  const result = outcome(report.title);
  const sides = getReportSideLabels(parsed, possessions?.map(p => p.cellKey) ?? []);
  // A cleared lair is already expressed by the battle result and needs no separate message.
  // Keep all other notes (including explanations for unsuccessful battles).
  const notes = parsed.rounds === undefined
    ? parsed.notes
    : parsed.notes.filter(note => !/^Логово зачищено\.?$/iu.test(note.trim()));

  return (
    <div className={styles.details}>
      <header className={styles.battleHeader}>
        <div className={styles.battleIdentity}>
          {result && <span className={result.style}><Swords aria-hidden="true" size={20} />{result.label}</span>}
          <div>
            <h3>{parsed.target ?? report.title}</h3>
            {parsed.from && <span className={styles.origin}>Откуда: {parsed.from}</span>}
          </div>
        </div>
        {parsed.rounds !== undefined && <div className={styles.rounds}>
          <span>Раундов</span><strong>{format.format(parsed.rounds)}</strong>
        </div>}
      </header>
      {parsed.rounds !== undefined && <>
        <Army title="Атакующие" troops={parsed.attackers} side={sides.attackers} />
        <Army title="Защитники" troops={parsed.defenders} side={sides.defenders} />
        <Loot loot={parsed.loot} />
      </>}
      {!!notes.length && <ul className={styles.notes}>
        {notes.map((note, index) => <li key={index}>{note}</li>)}
      </ul>}
    </div>
  );
}

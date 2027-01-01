import { useEffect, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import useModalStore from '@/store/useModalStore';
import { Trash2 } from 'lucide-react';
import type { DeleteReportsSelection, ReportFilter } from './inbox';
import { useInboxFeed } from './useInboxFeed';
import Accordion from '@/components/ui/Accordion/Accordion';
import BattleReportDetails from './BattleReportDetails';
import { getResearchReportTitle } from './researchReportTitle';
import styles from './Messages.module.sass';

const tabs = [
  { id: 'chats', label: 'Чаты' },
  { id: 'battle', label: 'Боевые отчёты' },
  { id: 'research', label: 'Исследователи' },
] as const;
type Tab = typeof tabs[number]['id'];
const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

function Reports({ research }: { research: boolean }) {
  const [filter, setFilter] = useState<ReportFilter | null>(null);
  const [levels, setLevels] = useState<number[]>([]);
  return <ReportFeed key={filter ?? 'all'} research={research} filter={filter} setFilter={setFilter}
    knownLevels={levels} setKnownLevels={setLevels} />;
}

function ReportFeed({ research, filter, setFilter, knownLevels, setKnownLevels }: {
  research: boolean;
  filter: ReportFilter | null;
  setFilter: (filter: ReportFilter | null) => void;
  knownLevels: number[];
  setKnownLevels: (levels: number[]) => void;
}) {
  const { rows, levels, error, authRequired, deleting, deleteError, remove } = useInboxFeed(research ? 'research' : 'battle', filter);
  const filterLevels = [...new Set([1, 2, 3, 4, 5, ...(levels ?? knownLevels), ...(research && filter && filter !== 'found' ? [Number(filter)] : [])])].sort((a,b) => a - b);
  useEffect(() => {
    if (levels) setKnownLevels(levels);
  }, [levels, setKnownLevels]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmation, setConfirmation] = useState<DeleteReportsSelection | null>(null);
  const selectedIds = rows?.filter(row => selected.has(row.id)).map(row => row.id) ?? [];
  useEffect(() => {
    const visible = new Set(rows?.map(row => row.id));
    setSelected(current => {
      const remaining = new Set([...current].filter(id => visible.has(id)));
      return remaining.size === current.size ? current : remaining;
    });
    if (!rows?.length) setConfirmation(null);
  }, [rows]);
  function toggleReport(id: string) {
    setSelected(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
  async function confirmDeletion() {
    if (!confirmation || deleting || (filter !== null && 'all' in confirmation)) return;
    const selection = 'ids' in confirmation
      ? { ids: confirmation.ids.filter(id => selectedIds.includes(id)) }
      : confirmation;
    if ('ids' in selection && !selection.ids.length) {
      setConfirmation(null);
      return;
    }
    if (await remove(selection)) setSelected(new Set());
    setConfirmation(null);
  }
  const logout = useAuthStore(state => state.logout);
  const closeModal = useModalStore(state => state.closeModal);
  const navigate = useNavigate();

  function reauthenticate() {
    closeModal();
    logout();
    navigate('/', { replace: true });
  }
  return (
    <div className={styles.reports}>
      {authRequired ? <div className={styles.empty}>
        <strong role="alert">{error}</strong>
        <p>Текущий вход был сохранён без новой сессии сообщений или срок сессии истёк. Сохранённые миссии и отчёты не удаляются при выходе.</p>
        <button type="button" className={styles.relogin} onClick={reauthenticate}>Выйти и войти снова</button>
      </div> : error && <p role="alert" className={styles.notice}>{error}</p>}
      {!rows && !error && <p role="status" className={styles.notice}>Загружаем отчёты…</p>}
      {!authRequired && <div className={styles.tools}>
        {confirmation ? <div className={styles.confirm} role="group" aria-label="Подтверждение удаления">
          <strong>{'all' in confirmation
            ? `Удалить всю историю вкладки «${research ? 'Исследователи' : 'Боевые отчёты'}»?`
            : `Удалить выбранные отчёты (${confirmation.ids.filter(id => selectedIds.includes(id)).length})?`}</strong>
          <button type="button" className={styles.danger} onClick={confirmDeletion} disabled={deleting}>
            {deleting ? 'Удаление…' : 'Удалить'}
          </button>
          <button type="button" autoFocus onClick={() => setConfirmation(null)} disabled={deleting}>Отмена</button>
        </div> : <div className={styles.commands}>
          <label className={styles.filter}>
            <span>{research ? 'Уровень владения' : 'Тип боя'}</span>
            <select aria-label={research ? "Фильтр по уровню найденных владений" : "Фильтр по типу боя"} value={filter ?? ''} disabled={deleting}
              onChange={event => {
                const value = event.target.value;
                setFilter(value === '' ? null : value as ReportFilter);
              }}>
              <option value="">{research ? 'Все отчёты' : 'Все битвы'}</option>
              {research ? <>
                <option value="found">Все находки</option>
                {filterLevels.map(level => <option key={level} value={level}>{level} ур.</option>)}
              </> : <>
                <option value="monster">С монстрами</option>
                <option value="player">С игроками</option>
              </>}
            </select>
          </label>
          <button type="button" onClick={() => setConfirmation({ ids: selectedIds })}
            disabled={!selectedIds.length || deleting}>
            <Trash2 size={16} aria-hidden="true" /> Удалить выбранные{selectedIds.length ? ` (${selectedIds.length})` : ''}
          </button>
          <button type="button" className={styles.deleteAll}
            onClick={() => setConfirmation({ all: true })} disabled={filter !== null || !rows?.length || deleting}
            title={filter !== null ? `Для удаления всех отчётов выберите «${research ? 'Все отчёты' : 'Все битвы'}»` : undefined}>Удалить все</button>
        </div>}
      </div>}
      {filter !== null && !authRequired && <p className={styles.filterHint}>Чтобы удалить все отчёты, выберите «{research ? 'Все отчёты' : 'Все битвы'}».</p>}
      {rows?.length === 0 && !error && <div className={styles.empty}>
        <strong>{filter !== null ? "Нет отчётов по выбранному фильтру" : research ? 'Отчётов исследователей пока нет' : 'Боевых отчётов пока нет'}</strong>
        <p>{filter !== null ? (research ? 'Выберите другой уровень или все отчёты.' : 'Выберите другой тип боя или все битвы.') : research ? 'Здесь появится результат каждой исследовательской миссии.' : 'Здесь появятся результаты завершённых боевых миссий.'}</p>
      </div>}
      {deleteError && !authRequired && <p role="alert" className={styles.deleteError}>{deleteError}</p>}
      {!!rows?.length && <Accordion ariaLabel={research ? 'Отчёты исследователей' : 'Список боевых отчётов'} items={rows.map(report => {
        const title = research ? getResearchReportTitle(report) : report.title;
        return {
          id: report.id,
          title,
          trailing: <label className={styles.pick}>
            <input type="checkbox" aria-label={'Выбрать отчёт: ' + title}
              checked={selected.has(report.id)} disabled={deleting || !!confirmation}
              onChange={() => toggleReport(report.id)} />
          </label>,
          meta: <time dateTime={new Date(report.createdAt).toISOString()}>{dateFormat.format(report.createdAt)}</time>,
          content: research ? <p className={styles.researchDetail}>{report.text}</p> : <BattleReportDetails report={report} />,
        };
      })} />}
    </div>
  );
}

export default function Messages() {
  const [tab, setTab] = useState<Tab>('chats');
  const ownerId = useAuthStore(state => state.profile?.id);
  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length :
      event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length :
      event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
    if (next === -1) return;
    event.preventDefault();
    setTab(tabs[next].id);
    document.getElementById('inbox-tab-' + tabs[next].id)?.focus();
  }
  return (
    <section className={styles.inbox} aria-label="Сообщения">
      <div className={styles.tabs} role="tablist" aria-label="Разделы сообщений">
        {tabs.map(({ id, label }, index) => (
          <button type="button" role="tab" id={'inbox-tab-' + id}
            key={id} aria-controls={'inbox-panel-' + id} aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={e => moveTab(e, index)}>
            {label}
          </button>
        ))}
      </div>
      {tabs.map(({ id }) => <div key={id} role="tabpanel" id={'inbox-panel-' + id}
        aria-labelledby={'inbox-tab-' + id} hidden={tab !== id} tabIndex={0} className={styles.panel}>
        {tab !== id ? null : id !== 'chats' ? <Reports key={id + ':' + ownerId} research={id === 'research'} /> :
          <div className={styles.empty}>
            <strong>Чаты пока недоступны</strong>
            <p>Отчёты о миссиях доступны в соседних вкладках.</p>
          </div>}
      </div>)}
    </section>
  );
}

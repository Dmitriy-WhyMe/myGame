import { useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import useModalStore from '@/store/useModalStore';
import { getBattleReports, getResearchReports } from './inbox';
import { useInboxFeed } from './useInboxFeed';
import Accordion from '@/components/ui/Accordion/Accordion';
import BattleReportDetails from './BattleReportDetails';
import styles from './Messages.module.sass';

const tabs = [
  { id: 'chats', label: 'Чаты' },
  { id: 'battle', label: 'Боевые отчёты' },
  { id: 'research', label: 'Исследователи' },
] as const;
type Tab = typeof tabs[number]['id'];
const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

function Reports({ research }: { research: boolean }) {
  const { rows, error, authRequired } = useInboxFeed(research ? getResearchReports : getBattleReports);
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
      {rows?.length === 0 && !error && <div className={styles.empty}>
        <strong>{research ? 'Отчётов исследователей пока нет' : 'Боевых отчётов пока нет'}</strong>
        <p>{research ? 'Здесь появится результат каждой исследовательской миссии.' : 'Здесь появятся результаты завершённых боевых миссий.'}</p>
      </div>}
      {!!rows?.length && <Accordion ariaLabel={research ? 'Отчёты исследователей' : 'Список боевых отчётов'} items={rows.map(report => ({
        id: report.id,
        title: report.title,
        meta: <time dateTime={new Date(report.createdAt).toISOString()}>{dateFormat.format(report.createdAt)}</time>,
        content: research ? <p className={styles.researchDetail}>{report.text}</p> : <BattleReportDetails report={report} />,
      }))} />}
    </div>
  );
}

export default function Messages() {
  const [tab, setTab] = useState<Tab>('chats');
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
        {tab !== id ? null : id !== 'chats' ? <Reports research={id === 'research'} /> :
          <div className={styles.empty}>
            <strong>Чаты пока недоступны</strong>
            <p>Отчёты о миссиях доступны в соседних вкладках.</p>
          </div>}
      </div>)}
    </section>
  );
}

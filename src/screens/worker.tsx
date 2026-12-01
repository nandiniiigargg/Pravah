// Collection worker experience: minimal reading, large targets, one clear action at a time.
import { useState, type ReactNode } from 'react';
import { AlertTriangle, Bell, Camera, CheckCircle2, ChevronRight, ClipboardList, MapPin, PartyPopper, TriangleAlert } from 'lucide-react';
import type { BinOutcome, Cleanliness, OutcomeReason, Task } from '../logic/types';
import * as E from '../logic/engine';
import { useAppState, useMe } from '../logic/store';
import { useT, type TKey } from '../logic/i18n';
import {
  AppBar, Banner, BellButton, Empty, Field, FileInput, FillBar, KV, PriorityPill, Section, Seg, StatusPill, TaskCard,
  fmtAgo, fmtDateTime, fmtTime, sameDay, useAction, useNav, useNow,
} from '../ui/kit';
import { CLEAN_LABEL, IssueList, OutcomePill } from './shared';

const PRANK = { urgent: 0, high: 1, normal: 2 } as const;
export function sortByUrgency(s: ReturnType<typeof useAppState>, now: number) {
  return (a: Task, b: Task) =>
    Number(E.isUpcoming(s, a, now)) - Number(E.isUpcoming(s, b, now)) ||
    PRANK[a.priority] - PRANK[b.priority] ||
    Number(E.isOverdue(s, b, now)) - Number(E.isOverdue(s, a, now)) ||
    E.taskBase(a) - E.taskBase(b);
}

export function WorkerToday() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const t = useT();
  const mine = E.visibleTasks(s, me);
  const active = mine.filter((x) => E.isActive(x) && !E.isUpcoming(s, x, now)).sort(sortByUrgency(s, now));
  const upcoming = mine.filter((x) => E.isUpcoming(s, x, now)).sort((a, b) => a.scheduledFor! - b.scheduledFor!);
  const next = active[0];
  const doneToday = mine.filter((x) => x.completedAt && sameDay(x.completedAt, now)).length;
  const c = next && E.getCluster(s, next.clusterId);
  const area = me.areaIds.map((a) => E.getArea(s, a)?.name).join(', ');
  const hour = new Date(now).getHours();
  return (
    <>
      <AppBar brand sub={`${area} · ${E.getContractor(s, me.contractorId!)?.name}`} right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <div>
          <h1 className="h-screen">{t('hello')}, {me.name.split(' ')[0]}</h1>
          <div className="muted" style={{ marginTop: 4 }}>{t('priorities')}</div>
        </div>
        {next && c ? (
          <button className="card hero tap" onClick={() => nav.push({ kind: 'task', id: next.id })} aria-label={`${t('nextTask')}: ${c.name}`}>
            <div className="row between" style={{ marginBottom: 10 }}>
              <span className="label" style={{ color: '#c9d8cc' }}>{t('nextTask')}</span>
              <span className={`pill ${next.priority === 'urgent' ? 's-critical' : next.priority === 'high' ? 's-high' : 's-neutral'}`}>
                {next.priority !== 'normal' && <AlertTriangle size={13} />}{t(`pr_${next.priority}` as TKey)}
              </span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>{next.binIds.length === 1 ? E.getBin(s, next.binIds[0])?.label : c.name}</div>
            <div style={{ color: '#dfe9e0', marginTop: 4 }}>
              {next.binIds.length === 1 ? `${next.binIds[0]} · ${c.name}` : `${next.triggerBinIds.length} ${t('of')} ${next.binIds.length} ${t('binsAtThreshold')}`}
            </div>
            <div className="grid2" style={{ marginTop: 14, gap: 8 }}>
              <div><div className="label">{t('assignedBins')}</div><div className="num" style={{ fontWeight: 700, fontSize: 18 }}>{next.binIds.length}</div></div>
              <div><div className="label">{t('requestGenerated')}</div><div className="num" style={{ fontWeight: 700, fontSize: 18 }}>{fmtTime(next.createdAt)}</div></div>
            </div>
            <div className="row between" style={{ marginTop: 14, background: 'rgba(255,255,255,0.1)', borderRadius: 12, padding: '12px 14px' }}>
              <span style={{ fontWeight: 650 }}>{next.state === 'assigned' ? t('acknowledge') : next.state === 'acknowledged' ? t('start') : next.state === 'in_progress' ? t('continue') : t('viewTask')}</span>
              <ChevronRight size={20} />
            </div>
            {E.isOverdue(s, next, now) && <div className="small" style={{ marginTop: 10, color: '#ffd2d2', fontWeight: 600 }}>{t('overdue')}</div>}
            {next.state === 'blocked' && <div className="small" style={{ marginTop: 10, color: '#ffd2d2', fontWeight: 600 }}>{t('blocked')}: {next.blockedReason}</div>}
          </button>
        ) : (
          <Empty title={t('noTasks')} body={t('noTasksBody')} icon={<CheckCircle2 size={30} />} />
        )}
        <div className="grid3">
          <button className="stat tap" onClick={() => nav.setTab('tasks')}><div className="v">{active.length}</div><div className="l">{t('assigned')}</div></button>
          <button className={`stat tap ${active.some((x) => x.priority === 'urgent') ? 'alert' : ''}`} onClick={() => nav.setTab('tasks')}><div className="v">{active.filter((x) => x.priority === 'urgent').length}</div><div className="l">{t('urgent')}</div></button>
          <button className="stat tap" onClick={() => nav.setTab('activity')}><div className="v">{doneToday}</div><div className="l">{t('completedToday')}</div></button>
        </div>
        {(active.length > 1 || upcoming.length > 0) && (
          <Section title={t('upcoming')} action={<button className="link" onClick={() => nav.setTab('tasks')}>{t('tasks')}</button>}>
            <div className="list">
              {[...active.slice(1), ...upcoming].slice(0, 4).map((x) => {
                const cc = E.getCluster(s, x.clusterId)!;
                return (
                  <button key={x.id} className="li" onClick={() => nav.push({ kind: 'task', id: x.id })}>
                    <div className="iconbox s-brand"><ClipboardList size={18} /></div>
                    <div className="grow">
                      <div style={{ fontWeight: 600 }}>{cc.name}</div>
                      <div className="xs muted">{E.isUpcoming(s, x, now) ? `${t('src_scheduled')} · ${fmtDateTime(x.scheduledFor)}` : `${t(`st_${x.state}` as TKey)} · ${x.binIds.length} ${t('bins')}`}</div>
                    </div>
                    <PriorityPill p={x.priority} />
                  </button>
                );
              })}
            </div>
          </Section>
        )}
        <button className="btn secondary full" onClick={() => nav.push({ kind: 'report' })}><TriangleAlert size={18} />{t('reportIssue')}</button>
        <div className="xs muted">{hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening'} shift · demo clock {fmtTime(now)}</div>
      </div>
    </>
  );
}

export function WorkerTasks() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const t = useT();
  const [tab, setTab] = useState<'active' | 'upcoming' | 'completed'>('active');
  const [sort, setSort] = useState<'urgency' | 'schedule'>('urgency');
  const mine = E.visibleTasks(s, me);
  const lists = {
    active: mine.filter((x) => E.isActive(x) && !E.isUpcoming(s, x, now)),
    upcoming: mine.filter((x) => E.isUpcoming(s, x, now)),
    completed: mine.filter((x) => !E.isActive(x)).sort((a, b) => (b.completedAt ?? b.cancelledAt ?? 0) - (a.completedAt ?? a.cancelledAt ?? 0)),
  };
  let list = lists[tab];
  if (tab !== 'completed') list = [...list].sort(sort === 'urgency' ? sortByUrgency(s, now) : (a, b) => E.taskBase(a) - E.taskBase(b));
  return (
    <>
      <AppBar title={t('tasks')} right={<BellButton />} />
      <div className="screen screen-pad stack">
        <Seg value={tab} onChange={setTab} options={[{ v: 'active', label: `${t('active')} · ${lists.active.length}` }, { v: 'upcoming', label: `${t('upcoming')} · ${lists.upcoming.length}` }, { v: 'completed', label: t('completed') }]} />
        {tab !== 'completed' && (
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <span className="xs muted">Sort</span>
            <button className={`chip ${sort === 'urgency' ? 'on' : ''}`} onClick={() => setSort('urgency')}>{t('sortUrgency')}</button>
            <button className={`chip ${sort === 'schedule' ? 'on' : ''}`} onClick={() => setSort('schedule')}>{t('sortSchedule')}</button>
          </div>
        )}
        {list.length ? list.slice(0, 30).map((x) => <TaskCard key={x.id} task={x} onClick={() => nav.push({ kind: 'task', id: x.id })} />) : <Empty title={t('noTasks')} />}
      </div>
    </>
  );
}

// ---------- Collection checklist ----------
const REASONS: OutcomeReason[] = ['access', 'capacity', 'damaged', 'unsafe', 'delay', 'other'];
export function Checklist({ id }: { id: string }) {
  const s = useAppState();
  const nav = useNav();
  const now = useNow();
  const t = useT();
  const act = useAction();
  const task = E.getTask(s, id);
  const [pending, setPending] = useState<Record<string, { o: BinOutcome; reason?: OutcomeReason; note: string }>>({});
  if (!task) return null;
  if (task.state !== 'in_progress') {
    return <><AppBar back title={t('checklist')} /><div className="screen screen-pad"><Banner tone="warn">This task is not in progress ({task.state}).</Banner></div></>;
  }
  const done = Object.keys(task.outcomes).length;
  const all = task.binIds.length;
  const rec = (binId: string, o: BinOutcome, reason?: OutcomeReason, note?: string) => {
    const r = act((st, u) => E.recordOutcome(st, u, task.id, binId, o, reason, note));
    if (r.ok) setPending((p) => { const n = { ...p }; delete n[binId]; return n; });
  };
  return (
    <>
      <AppBar back title={t('checklist')} sub={`${E.getCluster(s, task.clusterId)?.name} · ${task.id}`} />
      <div className="screen screen-pad no-nav has-sticky stack">
        <div className="card tight" aria-live="polite">
          <div className="row between"><b className="num">{done} {t('of')} {all} {t('bins')} {t('recorded')}</b><span className="xs muted">{Math.round((done / all) * 100)}%</span></div>
          <div style={{ marginTop: 8 }}><FillBar fill={(done / all) * 100} status="low" /></div>
        </div>
        {task.binIds.map((bid) => {
          const b = E.getBin(s, bid)!;
          const st = E.binStatus(s, b, now);
          const o = task.outcomes[bid];
          const p = pending[bid];
          const cur = p?.o ?? o?.outcome;
          return (
            <div key={bid} className="card" style={{ borderColor: o ? 'var(--leaf)' : undefined }}>
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <div className="h-card">{b.label}</div>
                  <div className="xs muted mono">{b.id}</div>
                </div>
                {o ? <OutcomePill o={o.outcome} /> : <StatusPill status={st} fill={st === 'unknown' ? undefined : b.fill} reason={E.unknownReason(s, b, now)} />}
              </div>
              <div className="outcomes" style={{ marginTop: 12 }}>
                {(['collected', 'partial', 'unable', 'not_required'] as BinOutcome[]).map((x) => (
                  <button key={x} className={`ob ${x} ${cur === x ? 'on' : ''}`} aria-pressed={cur === x} onClick={() => {
                    if (x === 'collected' || x === 'not_required') rec(bid, x);
                    else setPending((pp) => ({ ...pp, [bid]: { o: x, note: '' } }));
                  }}>
                    {x === 'collected' && <CheckCircle2 size={17} />}{t(x === 'collected' ? 'collected' : x === 'partial' ? 'partially' : x === 'unable' ? 'unable' : 'notRequired')}
                  </button>
                ))}
              </div>
              {p && (
                <div className="stack" style={{ marginTop: 12 }}>
                  <div className="label" style={{ color: 'var(--text)', fontWeight: 600 }}>{t('chooseReason')}</div>
                  <div className="outcomes">
                    {REASONS.map((r) => (
                      <button key={r} className={`ob ${p.reason === r ? 'on partial' : ''}`} onClick={() => setPending((pp) => ({ ...pp, [bid]: { ...p, reason: r } }))}>{t(`r_${r}` as TKey)}</button>
                    ))}
                  </div>
                  <input className="input" placeholder={p.reason === 'other' ? 'Describe the reason (required)' : t('addNote')} value={p.note} onChange={(e) => setPending((pp) => ({ ...pp, [bid]: { ...p, note: e.target.value } }))} />
                  <div className="grid2">
                    <button className="btn secondary" onClick={() => setPending((pp) => { const n = { ...pp }; delete n[bid]; return n; })}>{t('cancel')}</button>
                    <button className="btn primary" disabled={!p.reason || (p.reason === 'other' && !p.note.trim())} onClick={() => rec(bid, p.o, p.reason, p.note)}>{t('save')}</button>
                  </div>
                </div>
              )}
              {o && !p && (o.reason || o.note) && <div className="small muted" style={{ marginTop: 8 }}>{o.reason ? t(`r_${o.reason}` as TKey) : ''}{o.note ? ` — ${o.note}` : ''}</div>}
            </div>
          );
        })}
      </div>
      <div className="sticky-cta no-nav">
        <button className="btn primary full" disabled={done < all} onClick={() => nav.push({ kind: 'cleanliness', id: task.id })}>
          {t('nextArea')}{done < all ? ` (${done}/${all})` : ''}
        </button>
      </div>
    </>
  );
}

export function CleanlinessStep({ id }: { id: string }) {
  const s = useAppState();
  const nav = useNav();
  const t = useT();
  const act = useAction();
  const task = E.getTask(s, id);
  const [v, setV] = useState<Cleanliness | undefined>(task?.cleanliness?.status);
  const [note, setNote] = useState(task?.cleanliness?.note ?? '');
  const [photo, setPhoto] = useState(task?.cleanliness?.attachment);
  if (!task) return null;
  const needPhoto = s.settings.requirePhoto;
  return (
    <>
      <AppBar back title={t('surroundings')} sub={E.getCluster(s, task.clusterId)?.name} />
      <div className="screen screen-pad no-nav has-sticky stack-lg">
        <h1 className="h-section" style={{ fontSize: 21 }}>{t('areaQuestion')}</h1>
        <div className="stack">
          {(['clean', 'scattered', 'cleaned', 'needs_cleaning'] as Cleanliness[]).map((x) => (
            <button key={x} className={`option ${v === x ? 'on' : ''}`} aria-pressed={v === x} onClick={() => setV(x)}><span className="radio" />{t(`c_${x}` as TKey)}</button>
          ))}
        </div>
        <div className="xs muted">Recorded separately from bin collection: collecting the bins does not mean the space around them is clean.</div>
        <Field label={t('addNote')}><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div>
          <div className="label" style={{ marginBottom: 6 }}>{needPhoto ? t('photoRequired') : t('addPhoto')}</div>
          <FileInput value={photo} onChange={setPhoto} label={needPhoto ? t('photoRequired') : t('addPhoto')} />
        </div>
      </div>
      <div className="sticky-cta no-nav">
        <button className="btn primary full" disabled={!v || (needPhoto && !photo)} onClick={() => {
          if (act((st, u) => E.setCleanliness(st, u, task.id, v!, note, photo)).ok) nav.push({ kind: 'review', id: task.id });
        }}>{t('summary')}</button>
      </div>
    </>
  );
}

export function ReviewStep({ id }: { id: string }) {
  const s = useAppState();
  const nav = useNav();
  const now = useNow();
  const t = useT();
  const act = useAction();
  const task = E.getTask(s, id);
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  if (!task) return null;
  const collected = task.binIds.filter((b) => ['collected', 'not_required'].includes(task.outcomes[b]?.outcome));
  const follow = task.binIds.filter((b) => task.outcomes[b] && !['collected', 'not_required'].includes(task.outcomes[b].outcome));
  if (done || !E.isActive(task)) {
    const partial = task.state === 'partial';
    return (
      <>
        <AppBar title="" />
        <div className="screen screen-pad no-nav stack-lg fade-in" style={{ textAlign: 'center', paddingTop: 40 }}>
          <div className="iconbox" style={{ width: 76, height: 76, borderRadius: 38, margin: '0 auto', background: partial ? 'var(--high-bg)' : 'var(--low-bg)', color: partial ? 'var(--high)' : 'var(--low)' }}>
            {partial ? <AlertTriangle size={38} /> : <PartyPopper size={36} />}
          </div>
          <h1 className="h-screen">{partial ? t('partlyRecorded') : t('collectionRecorded')}</h1>
          <div className="muted">{collected.length} {t('of')} {task.binIds.length} {t('bins')} · {fmtTime(task.completedAt)}<br />Your supervisor and municipal records are updated.</div>
          {partial && <Banner tone="warn">{follow.join(', ')} kept as outstanding. Your supervisor can create a follow-up.</Banner>}
          <button className="btn primary full" onClick={() => { nav.popTo(0); nav.setTab('today'); }}>{t('backToToday')}</button>
        </div>
      </>
    );
  }
  const missing = E.missingOutcomes(task);
  return (
    <>
      <AppBar back title={t('summary')} sub={`${E.getCluster(s, task.clusterId)?.name} · ${task.id}`} />
      <div className="screen screen-pad no-nav has-sticky stack-lg">
        <div className="grid2">
          <div className="stat"><div className="v" style={{ color: 'var(--low)' }}>{collected.length}</div><div className="l">{t('binsCollected')}</div></div>
          <div className={`stat ${follow.length ? 'warn' : ''}`}><div className="v">{follow.length}</div><div className="l">{t('followUp')}</div></div>
        </div>
        {missing.length > 0 && <Banner tone="critical">{missing.length} {t('bins')} still need an outcome.</Banner>}
        <div className="card">
          <KV rows={[
            ...task.binIds.map((b) => [E.getBin(s, b)?.label ?? b, task.outcomes[b] ? <OutcomePill o={task.outcomes[b].outcome} /> : '—'] as [string, ReactNode]),
            [t('surroundings'), task.cleanliness ? CLEAN_LABEL[task.cleanliness.status] : '—'],
            [t('recordedAt'), fmtTime(now)],
          ]} />
          {task.cleanliness?.attachment && <div className="row small muted" style={{ marginTop: 8 }}><Camera size={15} />Photo attached</div>}
        </div>
        <Field label={t('addNote')}><textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <button className="btn ghost full" onClick={() => nav.pop()}>{t('back')}</button>
      </div>
      <div className="sticky-cta no-nav">
        <button className="btn primary full" disabled={missing.length > 0 || !task.cleanliness} onClick={() => {
          if (act((st, u) => E.completeTask(st, u, task.id, note)).ok) setDone(true);
        }}>{t('confirmOutcome')}</button>
      </div>
    </>
  );
}

export function WorkerActivity() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const t = useT();
  const done = E.visibleTasks(s, me).filter((x) => !E.isActive(x)).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  const issues = E.visibleIssues(s, me).sort((a, b) => b.createdAt - a.createdAt);
  const unread = E.visibleNotifications(s, me).filter((n) => !n.readBy.includes(me.id)).length;
  const m = E.taskMetrics(s, done.filter((x) => x.completedAt! > now - 7 * 24 * 60 * E.MIN), now);
  return (
    <>
      <AppBar title={t('activity')} right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <button className="card tap row" onClick={() => nav.push({ kind: 'notifications' })}>
          <div className="iconbox s-brand"><Bell size={18} /></div>
          <div className="grow"><div style={{ fontWeight: 600 }}>{t('notifications')}</div><div className="xs muted">{unread} unread</div></div>
          <ChevronRight size={18} className="muted" />
        </button>
        <div className="grid2">
          <div className="stat"><div className="v">{m.completed + m.partial}</div><div className="l">Collections, last 7 days</div></div>
          <div className="stat"><div className="v">{issues.length}</div><div className="l">Issues I reported</div></div>
        </div>
        <Section title={t('myHistory')}>
          {done.length ? <div className="stack">{done.slice(0, 12).map((x) => <TaskCard key={x.id} task={x} onClick={() => nav.push({ kind: 'task', id: x.id })} />)}</div> : <Empty title="No completed tasks yet" />}
        </Section>
        <Section title="Issues I reported" action={<button className="link" onClick={() => nav.push({ kind: 'report' })}><MapPin size={14} style={{ verticalAlign: -2 }} /> {t('reportIssue')}</button>}>
          {issues.length ? <IssueList issues={issues.slice(0, 10)} /> : <Empty title="No issues reported" />}
        </Section>
        <div className="xs muted">Last updated {fmtAgo(now, now)}.</div>
      </div>
    </>
  );
}

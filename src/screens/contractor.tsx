// Contractor / supervisor experience: coordination, assignment and exception handling.
import { useState } from 'react';
import { AlertTriangle, ChevronRight, History, Wrench } from 'lucide-react';
import * as E from '../logic/engine';
import { useAppState, useMe } from '../logic/store';
import {
  AppBar, BellButton, Chips, Empty, PriorityPill, Section, Stat, StatePill, TaskCard, fmtDur, initials, useAction, useNav, useNow,
} from '../ui/kit';
import { sortByUrgency } from './worker';

export function ContractorOverview() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const tasks = E.visibleTasks(s, me);
  const active = tasks.filter((t) => E.isActive(t) && !E.isUpcoming(s, t, now)).sort(sortByUrgency(s, now));
  const unassigned = active.filter((t) => t.state === 'new');
  const urgent = active.filter((t) => t.priority === 'urgent');
  const overdue = active.filter((t) => E.isOverdue(s, t, now) || E.isAckOverdue(s, t, now));
  const approaching = active.filter((t) => !E.isOverdue(s, t, now) && (E.deadline(s, t) - now) / E.MIN <= 20);
  const exceptions = tasks.filter((t) => t.state === 'blocked' || (t.state === 'partial' && !t.followUpId));
  const working = new Set(active.filter((t) => t.state === 'in_progress').map((t) => t.workerId)).size;
  const issues = E.visibleIssues(s, me).filter((i) => i.status !== 'resolved');
  const clusters = E.visibleClusters(s, me);
  const go = (f: string) => nav.push({ kind: 'requests', filter: f });
  return (
    <>
      <AppBar title="Overview" sub={`${E.getContractor(s, me.contractorId!)?.name} · ${me.areaIds.map((a) => E.getArea(s, a)?.name).join(', ')}`} right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <div className="grid2">
          <Stat value={active.length} label="Active collection requests" onClick={() => nav.setTab('requests')} />
          <Stat value={urgent.length} label="Urgent requests" tone={urgent.length ? 'alert' : undefined} onClick={() => go('urgent')} />
          <Stat value={overdue.length} label="Overdue or delayed" tone={overdue.length ? 'alert' : undefined} onClick={() => go('overdue')} />
          <Stat value={working} label="Teams currently working" onClick={() => nav.setTab('teams')} />
        </div>

        <Section title="Priority actions">
          {unassigned.length + approaching.length + exceptions.length === 0 ? <Empty title="Nothing needs action right now" /> : (
            <div className="stack">
              {unassigned.map((t) => (
                <button key={t.id} className="card tap" onClick={() => nav.push({ kind: 'task', id: t.id })} style={{ borderLeft: '4px solid var(--info)' }}>
                  <div className="row between"><span className="pill s-info">Unassigned</span><PriorityPill p={t.priority} /></div>
                  <div className="h-card" style={{ marginTop: 8 }}>{E.getCluster(s, t.clusterId)?.name}</div>
                  <div className="small muted">{t.reason}</div>
                  <div className="row between" style={{ marginTop: 8 }}><span className="xs muted num">{t.id} · waiting {fmtDur((now - t.createdAt) / E.MIN)}</span><span className="link" style={{ minHeight: 0, padding: 0 }}>Review and assign <ChevronRight size={14} style={{ verticalAlign: -2 }} /></span></div>
                </button>
              ))}
              {approaching.filter((t) => t.state !== 'new').map((t) => (
                <button key={t.id} className="card tap row" onClick={() => nav.push({ kind: 'task', id: t.id })}>
                  <div className="iconbox s-high"><AlertTriangle size={18} /></div>
                  <div className="grow"><div style={{ fontWeight: 600 }}>{E.getCluster(s, t.clusterId)?.name} — approaching target</div><div className="xs muted">{t.id} · {fmtDur((E.deadline(s, t) - now) / E.MIN)} left · {E.userName(s, t.workerId)}</div></div>
                  <StatePill st={t.state} />
                </button>
              ))}
              {exceptions.map((t) => (
                <button key={t.id} className="card tap row" onClick={() => nav.push({ kind: 'task', id: t.id })}>
                  <div className="iconbox s-critical"><AlertTriangle size={18} /></div>
                  <div className="grow"><div style={{ fontWeight: 600 }}>{E.getCluster(s, t.clusterId)?.name} — {t.state === 'blocked' ? 'blocked' : 'partially completed'}</div><div className="xs muted">{t.id} · {t.state === 'blocked' ? t.blockedReason : 'Follow-up decision needed'}</div></div>
                  <StatePill st={t.state} />
                </button>
              ))}
            </div>
          )}
        </Section>

        <Section title="Area overview" action={<button className="link" onClick={() => nav.setTab('locations')}>Locations</button>}>
          <div className="list">
            {clusters.map((c) => {
              const ev = E.evaluate(s, c.id, now);
              return (
                <button key={c.id} className="li" onClick={() => nav.push({ kind: 'cluster', id: c.id })}>
                  <div className="grow">
                    <div style={{ fontWeight: 600 }}>{c.name}</div>
                    <div className="xs muted num">{ev.highIds.length}/{ev.total} at threshold · {ev.criticalIds.length} critical · {ev.unknown} unknown</div>
                  </div>
                  {ev.criticalIds.length ? <span className="pill s-critical">Critical</span> : ev.demand ? <span className="pill s-high">Demand</span> : ev.coverage !== 'full' ? <span className="pill s-unknown">Coverage gap</span> : <span className="pill s-low">Monitoring</span>}
                </button>
              );
            })}
          </div>
        </Section>

        <div className="list">
          <button className="li" onClick={() => nav.push({ kind: 'issues' })}>
            <div className="iconbox s-unknown"><Wrench size={18} /></div>
            <div className="grow"><div style={{ fontWeight: 600 }}>Maintenance & operational issues</div><div className="xs muted">{issues.length} open · {issues.filter((i) => i.reportedBy === 'system').length} automated device warnings</div></div>
            <ChevronRight size={18} className="muted" />
          </button>
          <button className="li" onClick={() => nav.push({ kind: 'history' })}>
            <div className="iconbox s-brand"><History size={18} /></div>
            <div className="grow"><div style={{ fontWeight: 600 }}>Service history</div><div className="xs muted">Completed tasks, response times and outcomes</div></div>
            <ChevronRight size={18} className="muted" />
          </button>
        </div>
      </div>
    </>
  );
}

type RF = 'all' | 'unassigned' | 'assigned' | 'in_progress' | 'urgent' | 'overdue' | 'completed';
export function ContractorRequests({ initial }: { initial?: RF }) {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const [f, setF] = useState<RF>(initial ?? 'all');
  const tasks = E.visibleTasks(s, me).filter((t) => !E.isUpcoming(s, t, now) || f === 'all');
  const act = tasks.filter((t) => E.isActive(t));
  const sets: Record<RF, typeof tasks> = {
    all: [...act.sort(sortByUrgency(s, now)), ...tasks.filter((t) => !E.isActive(t) && !t.seed).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))],
    unassigned: act.filter((t) => t.state === 'new'),
    assigned: act.filter((t) => ['assigned', 'acknowledged'].includes(t.state)),
    in_progress: act.filter((t) => t.state === 'in_progress' || t.state === 'blocked'),
    urgent: act.filter((t) => t.priority === 'urgent'),
    overdue: act.filter((t) => E.isOverdue(s, t, now) || E.isAckOverdue(s, t, now)),
    completed: tasks.filter((t) => !E.isActive(t)).sort((a, b) => (b.completedAt ?? b.cancelledAt ?? 0) - (a.completedAt ?? a.cancelledAt ?? 0)),
  };
  const L: Record<RF, string> = { all: 'All', unassigned: 'Unassigned', assigned: 'Assigned', in_progress: 'In progress', urgent: 'Urgent', overdue: 'Overdue', completed: 'Completed' };
  const list = sets[f];
  return (
    <>
      <AppBar back={!!initial} title="Requests" sub="Collection requests in your areas" right={<BellButton />} />
      <div className="screen screen-pad stack">
        <Chips value={f} onChange={setF} options={(Object.keys(L) as RF[]).map((k) => ({ v: k, label: L[k], count: sets[k].length }))} />
        {list.length ? list.slice(0, 40).map((t) => <TaskCard key={t.id} task={t} onClick={() => nav.push({ kind: 'task', id: t.id })} showWorker />) : <Empty title={`No ${L[f].toLowerCase()} requests`} />}
        {f === 'completed' && <div className="xs muted">Includes seeded history. Use Service history for filters and metrics.</div>}
      </div>
    </>
  );
}

export function ContractorTeams() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const act = useAction();
  const workers = s.users.filter((u) => u.role === 'worker' && u.contractorId === me.contractorId && u.active);
  const active = E.visibleTasks(s, me).filter((t) => E.isActive(t) && !E.isUpcoming(s, t, now)).sort(sortByUrgency(s, now));
  return (
    <>
      <AppBar title="Teams" sub={`${workers.length} collection workers`} right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <Section title="Collection workers">
          <div className="list">
            {workers.map((w) => {
              const mine = s.tasks.filter((t) => t.workerId === w.id);
              const cur = mine.find((t) => t.state === 'in_progress') ?? mine.find((t) => E.isActive(t) && !E.isUpcoming(s, t, now));
              const activeN = mine.filter((t) => E.isActive(t) && !E.isUpcoming(s, t, now)).length;
              const done7 = mine.filter((t) => t.completedAt && t.completedAt > now - 7 * 24 * 60 * E.MIN).length;
              return (
                <div key={w.id} className="li" style={{ alignItems: 'flex-start' }}>
                  <div className="avatar">{initials(w.name)}</div>
                  <div className="grow">
                    <div className="row between"><div style={{ fontWeight: 600 }}>{w.name}</div>
                      <span className={`pill ${w.available === false ? 's-neutral' : cur?.state === 'in_progress' ? 's-high' : 's-low'}`}>{w.available === false ? 'Unavailable' : cur?.state === 'in_progress' ? 'Occupied' : 'Available'}</span></div>
                    <div className="xs muted">{w.team} · {w.areaIds.map((a) => E.getArea(s, a)?.name).join(', ')} · <span className="mono">{w.id}</span></div>
                    <div className="small" style={{ marginTop: 4 }}>
                      {cur ? <button className="link" style={{ padding: 0, minHeight: 0 }} onClick={() => nav.push({ kind: 'task', id: cur.id })}>Current: {cur.id} · {E.getCluster(s, cur.clusterId)?.name} ({cur.state.replace('_', ' ')})</button> : <span className="muted">No current task</span>}
                    </div>
                    <div className="xs muted num">{activeN} active · {done7} completed in 7 days</div>
                    <button className="link xs" style={{ minHeight: 32 }} onClick={() => act((st, u) => {
                      if (u.role !== 'contractor') return 'Only supervisors can change availability.';
                      const x = st.users.find((y) => y.id === w.id)!;
                      if (x.contractorId !== u.contractorId) return 'Worker belongs to another contractor.';
                      x.available = x.available === false;
                      E.log(st, 'Availability updated', u.id, w.id, x.available ? 'Available' : 'Unavailable');
                      return null;
                    }, 'Availability updated')}>{w.available === false ? 'Mark available' : 'Mark unavailable'}</button>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
        <Section title="Progress tracking">
          {active.length ? (
            <div className="stack">
              {active.map((t) => {
                const steps = [t.createdAt, t.assignedAt, t.acknowledgedAt, t.startedAt, Object.keys(t.outcomes).length ? 1 : undefined, t.completedAt];
                const rem = (E.deadline(s, t) - now) / E.MIN;
                const over = E.isOverdue(s, t, now);
                return (
                  <button key={t.id} className="card tap" onClick={() => nav.push({ kind: 'task', id: t.id })}>
                    <div className="row between"><div className="h-card">{E.getCluster(s, t.clusterId)?.name}</div><StatePill st={t.state} /></div>
                    <div className="xs muted">{t.id} · {t.workerId ? E.userName(s, t.workerId) : 'Unassigned'}</div>
                    <div className="row" style={{ gap: 4, margin: '10px 0 6px' }} aria-label="Progress steps">
                      {['Created', 'Assigned', 'Acknowledged', 'Started', 'Outcomes', 'Completed'].map((l, i) => (
                        <div key={l} className="grow" title={l}><div style={{ height: 6, borderRadius: 3, background: steps[i] ? 'var(--green)' : over ? 'var(--critical-bg)' : '#e4e9e3' }} /><div className="xs muted" style={{ fontSize: 10, marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden' }}>{l}</div></div>
                      ))}
                    </div>
                    <div className="row between small num">
                      <span>Elapsed {fmtDur((now - E.taskBase(t)) / E.MIN)}</span>
                      <span style={{ color: over ? 'var(--critical)' : rem < 15 ? 'var(--high)' : undefined, fontWeight: 600 }}>{over ? `${fmtDur(-rem)} overdue` : `${fmtDur(rem)} to target`}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : <Empty title="No active tasks" />}
          <div className="xs muted" style={{ marginTop: 8 }}>No live GPS tracking — progress comes from task updates recorded by workers.</div>
        </Section>
      </div>
    </>
  );
}

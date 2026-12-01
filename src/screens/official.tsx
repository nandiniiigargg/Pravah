// Municipal official experience: oversight, accountability and planning (decision support only).
import { useState } from 'react';
import { AlertTriangle, BarChart3, ChevronRight, ClipboardCheck, FileText, Lightbulb, Repeat } from 'lucide-react';
import type { Recommendation, Task } from '../logic/types';
import * as E from '../logic/engine';
import { useAppState, useMe } from '../logic/store';
import {
  AppBar, Banner, BarChart, BellButton, Chips, Empty, Field, Section, Seg, Sheet, Stat, TaskCard, fmtDate, fmtDateTime, fmtDur, useAction, useNav, useNow,
} from '../ui/kit';
import { ClusterCard, IssueList } from './shared';

const DAY = 24 * 60 * E.MIN;
type Range = '1' | '7' | '14';
const RANGE_OPTS: { v: Range; label: string }[] = [{ v: '1', label: 'Today' }, { v: '7', label: '7 days' }, { v: '14', label: '14 days' }];

function recurring(s: ReturnType<typeof useAppState>, binIds: string[], from: number, to: number) {
  return binIds.map((id) => {
    const b = E.getBin(s, id)!;
    const ep = E.fillEpisodes(s, id, from, to);
    const iss = s.issues.filter((i) => i.binId === id && i.createdAt >= from);
    return {
      b, ...ep,
      collections: s.tasks.filter((t) => t.completedAt && t.completedAt >= from && t.binIds.includes(id) && t.outcomes[id]?.outcome === 'collected').length,
      overflow: iss.filter((i) => i.type === 'overflow_reported').length,
      cleanliness: iss.filter((i) => i.type === 'surrounding_waste' || i.type === 'cleanliness_unresolved').length,
      maintenance: s.issues.filter((i) => i.binId === id && (E.DEVICE_ISSUES.includes(i.type) || i.type === 'bin_damage')).length,
      unresolvedMaint: s.issues.filter((i) => i.binId === id && i.status !== 'resolved' && (E.DEVICE_ISSUES.includes(i.type) || i.type === 'bin_damage')).length,
    };
  });
}

export function OfficialOverview() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const [range, setRange] = useState<Range>('7');
  const from = range === '1' ? new Date(now).setHours(0, 0, 0, 0) : now - Number(range) * DAY;
  const clusters = E.visibleClusters(s, me);
  const bins = clusters.flatMap((c) => E.clusterBins(s, c.id));
  const tasks = E.visibleTasks(s, me);
  const valid = bins.filter((b) => E.isReadingValid(s, b, now));
  const critical = bins.filter((b) => E.binStatus(s, b, now) === 'critical');
  const unresolved = tasks.filter((t) => E.isActive(t) && !E.isUpcoming(s, t, now));
  const overdue = unresolved.filter((t) => E.isOverdue(s, t, now));
  const unack = unresolved.filter((t) => E.isAckOverdue(s, t, now));
  const maint = E.visibleIssues(s, me).filter((i) => i.status !== 'resolved');
  const rec = recurring(s, bins.map((b) => b.id), from, now).filter((r) => r.high >= 2 || r.critical >= 1).sort((a, b) => b.critical - a.critical || b.high - a.high).slice(0, 4);
  const contractors = s.contractors.filter((c) => c.areaIds.some((a) => me.areaIds.includes(a)));
  return (
    <>
      <AppBar title="Overview" sub={`${me.areaIds.map((a) => `${E.getArea(s, a)?.name} (${E.getArea(s, a)?.ward})`).join(' · ')}`} right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <Seg value={range} onChange={setRange} options={RANGE_OPTS} />
        <div className="grid2">
          <Stat value={`${valid.length}/${bins.length}`} label="Monitored points with valid readings" onClick={() => nav.setTab('areas')} />
          <Stat value={critical.length} label="Critical bins (now)" tone={critical.length ? 'alert' : undefined} onClick={() => nav.setTab('areas')} />
          <Stat value={unresolved.length} label="Unresolved requests" tone={unresolved.length ? 'warn' : undefined} onClick={() => nav.setTab('issues')} />
          <Stat value={overdue.length} label="Overdue collection tasks" tone={overdue.length ? 'alert' : undefined} onClick={() => nav.setTab('issues')} />
        </div>
        <Stat value={maint.length} label="Active maintenance and operational issues" onClick={() => nav.push({ kind: 'issues' })} />

        <Section title="Locations requiring attention">
          <div className="stack">
            {[...overdue, ...unack.filter((t) => !overdue.includes(t))].map((t) => (
              <button key={t.id} className="card tap row" onClick={() => nav.push({ kind: 'task', id: t.id })}>
                <div className="iconbox s-critical"><AlertTriangle size={18} /></div>
                <div className="grow"><div style={{ fontWeight: 600 }}>{E.getCluster(s, t.clusterId)?.name}</div><div className="xs muted">{t.id} · {E.isOverdue(s, t, now) ? `response overdue by ${fmtDur((now - E.deadline(s, t)) / E.MIN)}` : 'not acknowledged within target'} · {E.getContractor(s, t.contractorId)?.name}</div></div>
                <ChevronRight size={18} className="muted" />
              </button>
            ))}
            {critical.filter((b) => !overdue.some((t) => t.binIds.includes(b.id))).map((b) => (
              <button key={b.id} className="card tap row" onClick={() => nav.push({ kind: 'bin', id: b.id })}>
                <div className="iconbox s-critical"><AlertTriangle size={18} /></div>
                <div className="grow"><div style={{ fontWeight: 600 }}>{b.label} · {b.fill}%</div><div className="xs muted">{b.id} · critical fill level (sensor reading)</div></div>
                <ChevronRight size={18} className="muted" />
              </button>
            ))}
            {rec.map((r) => (
              <button key={r.b.id} className="card tap row" onClick={() => nav.push({ kind: 'bin', id: r.b.id })}>
                <div className="iconbox s-high"><Repeat size={18} /></div>
                <div className="grow"><div style={{ fontWeight: 600 }}>{r.b.label}</div><div className="xs muted">{r.b.id} · {r.high} high / {r.critical} critical fill-level events in period</div></div>
                <ChevronRight size={18} className="muted" />
              </button>
            ))}
            {!overdue.length && !unack.length && !critical.length && !rec.length && <Empty title="No locations need attention in this period" />}
          </div>
        </Section>

        <Section title="Contractor response" action={<button className="link" onClick={() => nav.setTab('performance')}>Details</button>}>
          <div className="list">
            {contractors.map((c) => {
              const m = E.taskMetrics(s, tasks.filter((t) => t.contractorId === c.id && E.taskBase(t) >= from && !E.isUpcoming(s, t, now)), now);
              return (
                <div key={c.id} className="li">
                  <div className="grow">
                    <div style={{ fontWeight: 600 }}>{c.name}</div>
                    <div className="xs muted num">{m.received} requests · avg ack {fmtDur(m.avgAckMin)} (n={m.ackN}) · avg completion {fmtDur(m.avgCompleteMin)} (n={m.doneN})</div>
                  </div>
                  {m.overdueNow ? <span className="pill s-critical num">{m.overdueNow} overdue</span> : <span className="pill s-neutral num">{m.unresolved} open</span>}
                </div>
              );
            })}
          </div>
        </Section>

        <Section title="Oversight tools">
          <div className="list">
            {[
              { k: 'recurring', icon: <Repeat size={18} />, t: 'Recurring problem locations', d: 'High and critical fill-level events by location' },
              { k: 'planning', icon: <Lightbulb size={18} />, t: 'Planning insights', d: 'Decision-support observations and recommendations' },
              { k: 'reports', icon: <FileText size={18} />, t: 'Reports & history', d: 'Filter collection records, export CSV' },
            ].map((x) => (
              <button key={x.k} className="li" onClick={() => nav.push({ kind: x.k })}>
                <div className="iconbox s-brand">{x.icon}</div>
                <div className="grow"><div style={{ fontWeight: 600 }}>{x.t}</div><div className="xs muted">{x.d}</div></div>
                <ChevronRight size={18} className="muted" />
              </button>
            ))}
          </div>
        </Section>
        <div className="xs muted">Demonstration data for Khar and Santacruz East only — no claim of city-wide coverage. Not an official BMC system.</div>
      </div>
    </>
  );
}

export function OfficialAreas() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const areas = s.areas.filter((a) => me.areaIds.includes(a.id) && !a.archived);
  const [area, setArea] = useState(areas[0]?.id);
  return (
    <>
      <AppBar title="Areas" sub="Area → cluster → bin → history" right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <div className="stack">
          {areas.map((a) => {
            const cs = E.visibleClusters(s, me).filter((c) => c.areaId === a.id);
            const bins = cs.flatMap((c) => E.clusterBins(s, c.id));
            const valid = bins.filter((b) => E.isReadingValid(s, b, now)).length;
            const hi = bins.filter((b) => ['high', 'critical'].includes(E.binStatus(s, b, now))).length;
            const crit = bins.filter((b) => E.binStatus(s, b, now) === 'critical').length;
            const tasks = s.tasks.filter((t) => cs.some((c) => c.id === t.clusterId) && E.isActive(t) && !E.isUpcoming(s, t, now));
            const issues = s.issues.filter((i) => cs.some((c) => c.id === i.clusterId) && i.status !== 'resolved');
            return (
              <button key={a.id} className={`card tap ${area === a.id ? '' : ''}`} style={{ borderColor: area === a.id ? 'var(--green)' : undefined }} onClick={() => setArea(a.id)}>
                <div className="row between"><div><div className="h-card">{a.name}</div><div className="xs muted">{a.ward} · {a.city} (demo operational area)</div></div><ChevronRight size={18} className="muted" /></div>
                <div className="grid3" style={{ marginTop: 10, gap: 6 }}>
                  {[[`${cs.length}`, 'clusters'], [`${Math.round((valid / Math.max(1, bins.length)) * 100)}%`, 'coverage'], [`${hi}`, 'high-fill'], [`${crit}`, 'critical'], [`${tasks.length}`, 'active requests'], [`${tasks.filter((t) => E.isOverdue(s, t, now)).length}`, 'overdue']].map(([v, l]) => (
                    <div key={l}><div className="num" style={{ fontWeight: 700, fontSize: 18 }}>{v}</div><div className="xs muted">{l}</div></div>
                  ))}
                </div>
                <div className="xs muted" style={{ marginTop: 6 }}>{issues.length} maintenance / operational issues open</div>
              </button>
            );
          })}
        </div>
        {area && (
          <Section title={`Clusters in ${E.getArea(s, area)?.name}`}>
            <div className="stack">{E.visibleClusters(s, me).filter((c) => c.areaId === area).map((c) => <ClusterCard key={c.id} id={c.id} onClick={() => nav.push({ kind: 'cluster', id: c.id })} />)}</div>
          </Section>
        )}
        <button className="btn secondary full" onClick={() => nav.push({ kind: 'map' })}>Open illustrative map</button>
      </div>
    </>
  );
}

export function OfficialPerformance() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const [range, setRange] = useState<Range>('14');
  const [area, setArea] = useState('all');
  const from = range === '1' ? new Date(now).setHours(0, 0, 0, 0) : now - Number(range) * DAY;
  const tasks = E.visibleTasks(s, me).filter((t) => E.taskBase(t) >= from && !E.isUpcoming(s, t, now) && (area === 'all' || E.getCluster(s, t.clusterId)?.areaId === area));
  const contractors = s.contractors.filter((c) => c.areaIds.some((a) => me.areaIds.includes(a)) && (area === 'all' || c.areaIds.includes(area)));
  const days = Math.max(1, Number(range));
  const byDay = Array.from({ length: days }, (_, i) => {
    const d0 = new Date(now - (days - 1 - i) * DAY).setHours(0, 0, 0, 0);
    const d1 = d0 + DAY;
    const dayT = tasks.filter((t) => t.createdAt >= d0 && t.createdAt < d1 && t.source !== 'scheduled');
    const ack = dayT.filter((t) => t.acknowledgedAt).map((t) => (t.acknowledgedAt! - E.taskBase(t)) / E.MIN);
    return { label: new Date(d0).getDate().toString(), a: dayT.filter((t) => t.seed).length, b: dayT.filter((t) => !t.seed).length, ack: ack.length ? Math.round(ack.reduce((x, y) => x + y, 0) / ack.length) : 0 };
  });
  const resolved = tasks.filter((t) => !E.isActive(t)).length;
  return (
    <>
      <AppBar title="Performance" sub="Contractor response, from recorded events" right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <Seg value={range} onChange={setRange} options={RANGE_OPTS} />
        <Chips value={area} onChange={setArea} options={[{ v: 'all', label: 'All areas' }, ...me.areaIds.map((a) => ({ v: a, label: E.getArea(s, a)?.name ?? a }))]} />
        <Section title="Contractor comparison">
          <div className="card" style={{ overflowX: 'auto', padding: 12 }}>
            <table className="tbl">
              <thead><tr><th>Metric</th>{contractors.map((c) => <th key={c.id} className="r">{c.name.split(' ')[0]}</th>)}</tr></thead>
              <tbody>
                {(() => {
                  const ms = contractors.map((c) => ({ c, m: E.taskMetrics(s, tasks.filter((t) => t.contractorId === c.id), now), iss: s.issues.filter((i) => i.contractorId === c.id && i.status !== 'resolved').length, ts: tasks.filter((t) => t.contractorId === c.id) }));
                  const rows: [string, (x: typeof ms[0]) => string][] = [
                    ['Requests received', (x) => `${x.m.received}`],
                    ['Acknowledged', (x) => `${x.m.acknowledged}`],
                    ['Completed', (x) => `${x.m.completed}`],
                    ['Partially completed', (x) => `${x.m.partial}`],
                    ['Avg. acknowledgement', (x) => `${fmtDur(x.m.avgAckMin)} (n=${x.m.ackN})`],
                    ['Avg. completion', (x) => `${fmtDur(x.m.avgCompleteMin)} (n=${x.m.doneN})`],
                    ['Overdue now', (x) => `${x.m.overdueNow}`],
                    ['Finished after target', (x) => `${x.m.lateFinished}`],
                    ['Unresolved requests', (x) => `${x.m.unresolved}`],
                    ['Open issues', (x) => `${x.iss}`],
                    ['Bins not collected (outcomes)', (x) => `${x.ts.reduce((n, t) => n + Object.values(t.outcomes).filter((o) => o.outcome === 'unable' || o.outcome === 'partial').length, 0)}`],
                  ];
                  return rows.map(([l, f]) => <tr key={l}><td>{l}</td>{ms.map((x) => <td key={x.c.id} className="r">{f(x)}</td>)}</tr>);
                })()}
              </tbody>
            </table>
          </div>
          <div className="xs muted" style={{ marginTop: 6 }}>Raw counts and averages with record counts (n). No composite score or ranking. Areas and demand differ between contractors.</div>
        </Section>
        <Section title="Responsive requests by day">
          <div className="card"><BarChart data={byDay} /><div className="xs muted">Demand-triggered, urgent, safeguard and manual requests (excludes scheduled routes).</div></div>
        </Section>
        <Section title="Average acknowledgement time by day">
          <div className="card"><BarChart data={byDay.map((d) => ({ label: d.label, a: d.ack }))} unit=" min" colors={['var(--info)', 'var(--info)']} /><div className="xs muted">Target (prototype): {s.settings.ackTargetMin} min.</div></div>
        </Section>
        <Section title="Resolved vs unresolved">
          <div className="card">
            <div className="row" style={{ height: 14, borderRadius: 7, overflow: 'hidden', background: '#eef1ed' }}>
              <div style={{ width: `${(resolved / Math.max(1, tasks.length)) * 100}%`, height: '100%', background: 'var(--green)' }} />
              <div style={{ flex: 1, height: '100%', background: 'var(--high-raw)' }} />
            </div>
            <div className="legend" style={{ marginTop: 8 }}><span><i style={{ background: 'var(--green)' }} />Resolved {resolved}</span><span><i style={{ background: 'var(--high-raw)' }} />Unresolved {tasks.length - resolved}</span></div>
          </div>
        </Section>
        <button className="btn secondary full" onClick={() => nav.push({ kind: 'reports' })}><BarChart3 size={17} />Reports & history</button>
      </div>
    </>
  );
}

export function OfficialIssues() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const [f, setF] = useState<'unack' | 'overdue' | 'incomplete' | 'maint' | 'esc'>('overdue');
  const tasks = E.visibleTasks(s, me);
  const issues = E.visibleIssues(s, me).filter((i) => i.status !== 'resolved').sort((a, b) => b.createdAt - a.createdAt);
  const sets = {
    unack: tasks.filter((t) => E.isAckOverdue(s, t, now)),
    overdue: tasks.filter((t) => E.isOverdue(s, t, now)),
    incomplete: tasks.filter((t) => (t.state === 'partial' || t.state === 'blocked') && E.taskBase(t) > now - 14 * DAY).sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt)),
  };
  const esc = { tasks: tasks.filter((t) => t.flagged), issues: issues.filter((i) => i.status === 'escalated' || i.flagged) };
  return (
    <>
      <AppBar title="Issues" sub="Unresolved requests and escalations" right={<BellButton />} />
      <div className="screen screen-pad stack">
        <Chips value={f} onChange={setF} options={[
          { v: 'overdue', label: 'Overdue', count: sets.overdue.length }, { v: 'unack', label: 'Unacknowledged', count: sets.unack.length },
          { v: 'incomplete', label: 'Incomplete outcomes', count: sets.incomplete.length }, { v: 'maint', label: 'Maintenance', count: issues.length },
          { v: 'esc', label: 'Escalated / flagged', count: esc.tasks.length + esc.issues.length },
        ]} />
        {f === 'maint' ? (issues.length ? <IssueList issues={issues} /> : <Empty title="No unresolved issues" />)
          : f === 'esc' ? (
            <div className="stack">
              {esc.tasks.map((t) => <TaskCard key={t.id} task={t} onClick={() => nav.push({ kind: 'task', id: t.id })} showWorker />)}
              {esc.issues.length > 0 && <IssueList issues={esc.issues} />}
              {!esc.tasks.length && !esc.issues.length && <Empty title="Nothing escalated or flagged" />}
            </div>
          ) : sets[f].length ? sets[f].map((t: Task) => <TaskCard key={t.id} task={t} onClick={() => nav.push({ kind: 'task', id: t.id })} showWorker />) : <Empty title="None right now" />}
        <div className="xs muted">Officials can review records, add oversight notes and flag items. Records are never closed automatically without evidence.</div>
      </div>
    </>
  );
}

export function RecurringScreen() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const [range, setRange] = useState<'7' | '14'>('14');
  const bins = E.visibleClusters(s, me).flatMap((c) => E.clusterBins(s, c.id));
  const rows = recurring(s, bins.map((b) => b.id), now - Number(range) * DAY, now).sort((a, b) => b.critical - a.critical || b.high - a.high);
  return (
    <>
      <AppBar back title="Recurring problem locations" right={<BellButton />} />
      <div className="screen screen-pad no-nav stack-lg">
        <Seg value={range} onChange={setRange} options={[{ v: '7', label: '7 days' }, { v: '14', label: '14 days' }]} />
        <Banner>
          <b>High fill-level event</b>: reading crossed {s.settings.highThreshold}%. <b>Critical fill-level event</b>: crossed {s.settings.criticalThreshold}%. Both come from sensor readings alone. <b>Reported overflow</b>: an overflow incident recorded by a person. A high reading is not verified ground overflow.
        </Banner>
        <div className="card" style={{ padding: 10, overflowX: 'auto' }}>
          <table className="tbl">
            <thead><tr><th>Bin</th><th className="r">High</th><th className="r">Crit.</th><th className="r">Coll.</th><th className="r">Overflow rep.</th><th className="r">Maint.</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.b.id} onClick={() => nav.push({ kind: 'bin', id: r.b.id })} style={{ cursor: 'pointer' }}>
                  <td><div style={{ fontWeight: 600 }}>{r.b.id}</div><div className="xs muted">{r.b.label}</div></td>
                  <td className="r" style={{ color: r.high >= 5 ? 'var(--high)' : undefined, fontWeight: r.high >= 5 ? 700 : undefined }}>{r.high}</td>
                  <td className="r" style={{ color: r.critical ? 'var(--critical)' : undefined, fontWeight: r.critical ? 700 : undefined }}>{r.critical}</td>
                  <td className="r">{r.collections}</td>
                  <td className="r">{r.overflow}</td>
                  <td className="r">{r.maintenance}{r.unresolvedMaint ? ` (${r.unresolvedMaint} open)` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="xs muted">Coll. = bins recorded as collected in the period. Maint. = all-time device/damage issues. Tap a row for history.</div>
      </div>
    </>
  );
}

const CAT_LABEL: Record<Recommendation['category'], string> = { frequency: 'Review collection frequency', placement: 'Review bin placement or capacity', equipment: 'Inspect monitoring equipment', resources: 'Review contractor resource allocation', other: 'Other' };
export function PlanningScreen() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const act = useAction();
  const [sheet, setSheet] = useState<null | { areaId: string; clusterId?: string; category: Recommendation['category']; text: string }>(null);
  const clusters = E.visibleClusters(s, me);
  const from = now - 14 * DAY;
  const obs: { title: string; body: string; cat: Recommendation['category']; areaId: string; clusterId?: string; target?: { kind: string; id: string } }[] = [];
  for (const c of clusters) {
    const resp = s.tasks.filter((t) => t.clusterId === c.id && t.createdAt >= from && (t.source === 'demand' || t.source === 'urgent'));
    const days = new Set(resp.map((t) => new Date(t.createdAt).toDateString())).size;
    if (days >= 4) obs.push({ title: `${c.name} regularly reaches high fill before the scheduled route`, body: `Responsive collection was needed on ${days} of the last 14 days (${resp.length} requests).`, cat: 'frequency', areaId: c.areaId, clusterId: c.id, target: { kind: 'cluster', id: c.id } });
  }
  for (const ctr of s.contractors.filter((x) => x.areaIds.some((a) => me.areaIds.includes(a)))) {
    const m = E.taskMetrics(s, s.tasks.filter((t) => t.contractorId === ctr.id && E.taskBase(t) >= from && t.source !== 'scheduled'), now);
    if (m.lateFinished + m.overdueNow >= 2 || (m.avgAckMin ?? 0) > s.settings.ackTargetMin) obs.push({ title: `Recurring response delays — ${ctr.name}`, body: `${m.lateFinished} responsive requests finished after the ${s.settings.completionTargetMin}-min target; ${m.overdueNow} overdue now; average acknowledgement ${fmtDur(m.avgAckMin)} (n=${m.ackN}).`, cat: 'resources', areaId: ctr.areaIds[0] });
  }
  const binsAll = clusters.flatMap((c) => E.clusterBins(s, c.id));
  for (const b of binsAll) {
    const n = s.issues.filter((i) => i.binId === b.id && (E.DEVICE_ISSUES.includes(i.type) || i.type === 'bin_damage')).length;
    const c = E.getCluster(s, b.clusterId)!;
    if (n >= 2) obs.push({ title: `Frequent maintenance problems at ${b.id}`, body: `${n} device or damage issues recorded (${b.label}).`, cat: b.connection !== 'online' ? 'equipment' : 'placement', areaId: c.areaId, clusterId: c.id, target: { kind: 'bin', id: b.id } });
    const ep = E.fillEpisodes(s, b.id, from, now);
    if (ep.critical >= 3) obs.push({ title: `Prolonged / repeated critical fill at ${b.id}`, body: `${ep.critical} critical fill-level events in 14 days (${b.label}). Bin capacity or placement may not match local demand.`, cat: 'placement', areaId: c.areaId, clusterId: c.id, target: { kind: 'bin', id: b.id } });
  }
  const recs = s.recommendations.filter((r) => me.areaIds.includes(r.areaId)).sort((a, b) => b.at - a.at);
  return (
    <>
      <AppBar back title="Planning insights" right={<BellButton />} />
      <div className="screen screen-pad no-nav stack-lg">
        <Banner icon={<Lightbulb size={17} />}>Decision-support observations calculated from demo records. They are prompts for review, not autonomous policy decisions.</Banner>
        <Section title={`Observations (${obs.length})`}>
          {obs.length ? (
            <div className="stack">{obs.map((o, i) => (
              <div key={i} className="card">
                <div className="h-card">{o.title}</div>
                <div className="small muted" style={{ marginTop: 4 }}>{o.body}</div>
                <div className="pill s-brand" style={{ marginTop: 8 }}>Possible review: {CAT_LABEL[o.cat]}</div>
                <div className="row" style={{ marginTop: 10 }}>
                  {o.target && <button className="btn secondary sm" onClick={() => nav.push(o.target!)}>View records</button>}
                  <button className="btn soft sm" onClick={() => setSheet({ areaId: o.areaId, clusterId: o.clusterId, category: o.cat, text: `${CAT_LABEL[o.cat]}: ${o.title}.` })}>Record recommendation</button>
                </div>
              </div>
            ))}</div>
          ) : <Empty title="No patterns detected in this period" />}
        </Section>
        <Section title="Recorded recommendations" action={<button className="link" onClick={() => setSheet({ areaId: me.areaIds[0], category: 'other', text: '' })}>Add</button>}>
          {recs.length ? (
            <div className="list">{recs.map((r) => (
              <div key={r.id} className="li"><div className="iconbox s-brand"><ClipboardCheck size={18} /></div><div className="grow"><div className="small" style={{ fontWeight: 560 }}>{r.text}</div><div className="xs muted">{CAT_LABEL[r.category]} · {E.getArea(s, r.areaId)?.name}{r.clusterId ? ` · ${r.clusterId}` : ''} · {fmtDateTime(r.at)}</div></div></div>
            ))}</div>
          ) : <Empty title="No recommendations recorded yet" />}
        </Section>
      </div>
      {sheet && (
        <Sheet title="Planning recommendation" onClose={() => setSheet(null)}>
          <div className="stack">
            <Field label="Area"><select className="select" value={sheet.areaId} onChange={(e) => setSheet({ ...sheet, areaId: e.target.value, clusterId: undefined })}>{me.areaIds.map((a) => <option key={a} value={a}>{E.getArea(s, a)?.name}</option>)}</select></Field>
            <Field label="Cluster (optional)"><select className="select" value={sheet.clusterId ?? ''} onChange={(e) => setSheet({ ...sheet, clusterId: e.target.value || undefined })}><option value="">Whole area</option>{clusters.filter((c) => c.areaId === sheet.areaId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Type"><select className="select" value={sheet.category} onChange={(e) => setSheet({ ...sheet, category: e.target.value as Recommendation['category'] })}>{(Object.keys(CAT_LABEL) as Recommendation['category'][]).map((k) => <option key={k} value={k}>{CAT_LABEL[k]}</option>)}</select></Field>
            <Field label="Recommendation"><textarea className="textarea" value={sheet.text} onChange={(e) => setSheet({ ...sheet, text: e.target.value })} /></Field>
            <button className="btn primary full" onClick={() => { if (act((st, u) => E.addRecommendation(st, u, sheet), 'Recommendation recorded').ok) setSheet(null); }}>Save recommendation</button>
          </div>
        </Sheet>
      )}
    </>
  );
}


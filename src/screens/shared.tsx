// Screens reused across roles: bin, cluster, task and issue details, notifications, map, history, profile.
import React, { useState } from 'react';
import {
  AlertTriangle, BatteryLow, CheckCircle2, ChevronRight, Clock, Download, Flag, HelpCircle, LogOut, MapPin, Radio, RefreshCw,
  Wrench,
} from 'lucide-react';
import type { Bin, Issue, IssueType, Lang, Role, Task, User } from '../logic/types';
import * as E from '../logic/engine';
import { getState, persistence, setSession, useAppState, useMe, useSession } from '../logic/store';
import { LANG_NAMES, useT, type TKey } from '../logic/i18n';
import {
  AppBar, Banner, BarChart, BinRow, BellButton, Chips, Confirm, Empty, Field, FileInput, FillBar, KV, LineChart, OverduePills,
  PriorityPill, Section, Seg, Sheet, SourceTag, StatePill, Stat, StatusPill, TaskCard, fmtAgo, fmtDate, fmtDateTime, fmtDur, fmtTime,
  initials, useAction, useNav, useNow, useToast,
} from '../ui/kit';

// ======================= BIN DETAIL =======================
export function BinDetail({ id }: { id: string }) {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const b = E.getBin(s, id);
  const [days, setDays] = useState<'1' | '3' | '7'>('3');
  if (!b) return <><AppBar back title="Bin" /><div className="screen screen-pad"><Empty title="Bin not found" /></div></>;
  const status = E.binStatus(s, b, now);
  const reason = E.unknownReason(s, b, now);
  const c = E.getCluster(s, b.clusterId)!;
  const cover = E.coveringTask(s, b.id) ?? s.tasks.find((t) => E.isActive(t) && t.binIds.includes(b.id));
  const issues = s.issues.filter((i) => i.binId === b.id).sort((x, y) => y.createdAt - x.createdAt);
  const from = now - Number(days) * 24 * 60 * E.MIN;
  const pts = s.readings.filter((r) => r.binId === b.id && r.timestamp >= from).sort((x, y) => x.timestamp - y.timestamp).map((r) => ({ t: r.timestamp, v: r.fillPercent, seed: r.dataSource === 'seed' }));
  const ep = E.fillEpisodes(s, b.id, now - 14 * 24 * 60 * E.MIN, now);
  const canSeeTask = cover && E.visibleTasks(s, me).some((t) => t.id === cover.id);
  return (
    <>
      <AppBar back title={b.label} sub={`${b.id} · ${c.name}`} right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <div className="card">
          <div className="label">{status === 'unknown' ? 'Monitoring status' : 'Estimated fill level'}</div>
          <div className="row between" style={{ alignItems: 'flex-end', margin: '4px 0 10px' }}>
            <div className="big-num" style={{ fontSize: 44, color: status === 'unknown' ? 'var(--unknown)' : undefined }}>{status === 'unknown' ? 'Unknown' : `${b.fill}%`}</div>
            <StatusPill status={status} reason={reason} />
          </div>
          <FillBar fill={b.fill} status={status} height={14} />
          <div className="small muted" style={{ marginTop: 10 }}>
            {status === 'unknown'
              ? `${reason}. Last received ${b.fill}% ${fmtAgo(b.lastReadingAt, now)}. Do not treat as empty — manual inspection required.`
              : `Last reading ${fmtAgo(b.lastReadingAt, now)} (${fmtTime(b.lastReadingAt)}). Estimated from ultrasonic distance; not a measure of weight or volume.`}
          </div>
          {b.awaitingReadingSince && <div style={{ marginTop: 10 }}><Banner icon={<RefreshCw size={16} />}>Collection reported {fmtAgo(b.awaitingReadingSince, now)} — awaiting updated reading.</Banner></div>}
        </div>

        {cover && (
          <Section title="Active collection request">
            {canSeeTask ? <TaskCard task={cover} onClick={() => nav.push({ kind: 'task', id: cover.id })} showWorker={me.role !== 'worker'} />
              : <div className="card small">Covered by {cover.id} ({cover.state.replace('_', ' ')}).</div>}
          </Section>
        )}

        <Section title="Monitoring history" action={<Seg value={days} onChange={setDays} options={[{ v: '1', label: '24 h' }, { v: '3', label: '3 d' }, { v: '7', label: '7 d' }]} />}>
          <div className="card">
            <LineChart points={pts} high={s.settings.highThreshold} critical={s.settings.criticalThreshold} />
            <div className="legend" style={{ marginTop: 6 }}>
              <span><i style={{ background: 'var(--green)' }} />Fill reading</span>
              <span><i style={{ background: 'var(--info)' }} />Simulated during this demo</span>
              <span><i style={{ background: 'var(--high-raw)' }} />{s.settings.highThreshold}% threshold</span>
            </div>
            <div className="small muted" style={{ marginTop: 8 }}>Last 14 days: {ep.high} high fill-level events, {ep.critical} critical fill-level events (from {ep.readings} readings).</div>
          </div>
        </Section>

        <Section title="Details">
          <div className="card">
            <KV rows={[
              ['Location', b.label], ['Cluster', c.name], ['Area', E.getArea(s, c.areaId)?.name], ['Bin type', b.type],
              ['Contractor', E.getContractor(s, c.contractorId)?.name], ['Team', c.team],
              ['Last collection', b.lastCollectedAt ? fmtDateTime(b.lastCollectedAt) : '—'],
            ]} />
          </div>
        </Section>

        <Section title="Monitoring device">
          <div className="card">
            <KV rows={[
              ['Device ID', <span className="mono">{b.deviceId}</span>],
              ['Connection', b.connection === 'online' ? 'Online' : b.connection === 'offline' ? 'Offline' : 'Not reporting'],
              ['Last successful reading', fmtDateTime(b.lastReadingAt)],
              ['Battery', b.battery == null ? '—' : <span style={{ color: b.battery < s.settings.lowBatteryPct ? 'var(--critical)' : undefined }}>{b.battery}%</span>],
              ['Calibration', b.calibration === 'ok' ? 'OK' : 'Required'], ['Last service', fmtDate(b.lastServiceAt)],
              ['Data source', 'Simulated (prototype)'],
            ]} />
          </div>
        </Section>

        <Section title="Operational issues" action={(me.role === 'worker' || me.role === 'contractor' || me.role === 'admin') && <button className="link" onClick={() => nav.push({ kind: 'report', clusterId: c.id, binId: b.id })}>Report</button>}>
          {issues.length ? <IssueList issues={issues.slice(0, 6)} /> : <Empty title="No issues recorded" />}
        </Section>

        <div className="xs muted">Demo location — not a surveyed municipal collection point.</div>
      </div>
    </>
  );
}

// ======================= CLUSTER DETAIL =======================
export function ClusterDetail({ id }: { id: string }) {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const c = E.getCluster(s, id);
  const [manual, setManual] = useState(false);
  if (!c) return <><AppBar back title="Cluster" /><div className="screen screen-pad"><Empty title="Cluster not found" /></div></>;
  const ev = E.evaluate(s, c.id, now);
  const bins = E.clusterBins(s, c.id);
  const active = E.visibleTasks(s, me).filter((t) => t.clusterId === c.id && E.isActive(t));
  const history = s.tasks.filter((t) => t.clusterId === c.id && (t.state === 'completed' || t.state === 'partial')).sort((a, b) => b.completedAt! - a.completedAt!).slice(0, 5);
  const issues = s.issues.filter((i) => i.clusterId === c.id && i.status !== 'resolved');
  return (
    <>
      <AppBar back title={c.name} sub={`${c.id} · ${E.getArea(s, c.areaId)?.name}`} right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <div className={`card ${ev.demand || ev.criticalIds.length || ev.coverage !== 'full' ? '' : 'sage'}`}>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <div className="iconbox" style={{ background: ev.criticalIds.length ? 'var(--critical-bg)' : ev.demand ? 'var(--high-bg)' : ev.coverage !== 'full' ? 'var(--unknown-bg)' : '#fff', color: ev.criticalIds.length ? 'var(--critical)' : ev.demand ? 'var(--high)' : ev.coverage !== 'full' ? 'var(--unknown)' : 'var(--green)' }}>
              {ev.demand || ev.criticalIds.length || ev.coverage !== 'full' ? <AlertTriangle size={20} /> : <CheckCircle2 size={20} />}
            </div>
            <div className="grow">
              <div className="h-card">{ev.demand ? 'Collection demand identified' : ev.criticalIds.length ? 'Urgent bin — collection required' : ev.coverage !== 'full' ? 'Continue monitoring — coverage incomplete' : 'Continue monitoring'}</div>
              <div className="small" style={{ marginTop: 3 }}>{ev.summary}</div>
              {ev.criticalIds.length > 0 && <div className="small" style={{ marginTop: 6, color: 'var(--critical)', fontWeight: 600 }}>Urgent exception: {ev.criticalIds.join(', ')} at critical fill — collected without waiting for the cluster trigger.</div>}
              {ev.coverage !== 'full' && <div className="small" style={{ marginTop: 6, color: 'var(--unknown)', fontWeight: 600 }}>Monitoring coverage incomplete: {ev.unknown} of {ev.total} bins unknown{ev.coverage === 'insufficient' ? ' — too few valid readings to judge the cluster; inspect manually.' : '.'}</div>}
              <div className="xs muted" style={{ marginTop: 6 }}>Rule: {ev.required} of {ev.total} bins at {s.settings.highThreshold}%+ (prototype setting).</div>
            </div>
          </div>
        </div>
        <div className="grid3">
          <Stat value={`${ev.valid}/${ev.total}`} label="Valid coverage" />
          <Stat value={ev.highIds.length} label="At threshold" tone={ev.highIds.length ? 'warn' : undefined} />
          <Stat value={ev.criticalIds.length} label="Critical" tone={ev.criticalIds.length ? 'alert' : undefined} />
        </div>
        <div className="card tight">
          <KV rows={[['Contractor', E.getContractor(s, c.contractorId)?.name], ['Collection team', c.team], ['Offline devices', ev.offline], ['Open issues', issues.length], ['Latest collection', fmtDateTime(history[0]?.completedAt)]]} />
        </div>
        <Section title="Active requests" action={me.role === 'contractor' && <button className="link" onClick={() => setManual(true)}>New request</button>}>
          {active.length ? <div className="stack">{active.map((t) => <TaskCard key={t.id} task={t} onClick={() => nav.push({ kind: 'task', id: t.id })} showWorker={me.role !== 'worker'} />)}</div> : <Empty title="No active requests" />}
        </Section>
        <Section title={`Bins (${bins.length})`}>
          <div className="list">{bins.map((b) => <BinRow key={b.id} b={b} onClick={() => nav.push({ kind: 'bin', id: b.id })} />)}</div>
        </Section>
        <Section title="Recent collection history">
          {history.length ? (
            <div className="list">{history.map((t) => (
              <button key={t.id} className="li" onClick={() => nav.push({ kind: 'task', id: t.id })}>
                <div className="grow"><div style={{ fontWeight: 600 }}>{fmtDateTime(t.completedAt)}</div><div className="xs muted">{t.id} · {E.userName(s, t.workerId)} · {t.source}</div></div>
                <StatePill st={t.state} />
              </button>
            ))}</div>
          ) : <Empty title="No collections recorded yet" />}
        </Section>
      </div>
      {manual && <ManualRequestSheet clusterId={c.id} onClose={() => setManual(false)} />}
    </>
  );
}

function ManualRequestSheet({ clusterId, onClose }: { clusterId: string; onClose: () => void }) {
  const s = useAppState();
  const act = useAction();
  const nav = useNav();
  const bins = E.clusterBins(s, clusterId);
  const [sel, setSel] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [urgent, setUrgent] = useState(false);
  return (
    <Sheet title="Manual collection request" onClose={onClose}>
      <div className="stack">
        <div className="small muted">Use when a collection is needed that monitoring has not triggered (e.g. event waste, reported spill).</div>
        {bins.map((b) => (
          <label key={b.id} className="check"><input type="checkbox" checked={sel.includes(b.id)} onChange={(e) => setSel(e.target.checked ? [...sel, b.id] : sel.filter((x) => x !== b.id))} />{b.label} <span className="xs muted mono">{b.id}</span>{E.coveringTask(s, b.id) && <span className="xs muted">· in {E.coveringTask(s, b.id)!.id}</span>}</label>
        ))}
        <Field label="Reason"><textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why is this collection needed?" /></Field>
        <label className="check"><input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />Mark as urgent</label>
        <button className="btn primary full" onClick={() => {
          const r = act((st, u) => { const x = E.createManualRequest(st, u, clusterId, sel, note, urgent); return typeof x === 'string' ? x : null; }, 'Manual request created');
          if (r.ok) { onClose(); const t = getState().tasks[getState().tasks.length - 1]; nav.push({ kind: 'task', id: t.id }); }
        }}>Create request</button>
      </div>
    </Sheet>
  );
}

// ======================= TASK DETAIL =======================
export function TaskDetail({ id }: { id: string }) {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const t = useT();
  const act = useAction();
  const task = E.getTask(s, id);
  const [sheet, setSheet] = useState<null | 'assign' | 'block' | 'cancel' | 'delay' | 'flag' | 'unblock'>(null);
  if (!task || !E.visibleTasks(s, me).some((x) => x.id === id)) {
    return <><AppBar back title="Task" /><div className="screen screen-pad"><Empty title="Task not available" body="It may belong to another area or role." /></div></>;
  }
  const c = E.getCluster(s, task.clusterId)!;
  const isWorker = me.role === 'worker';
  const remaining = (E.deadline(s, task) - now) / E.MIN;
  const elapsed = (now - E.taskBase(task)) / E.MIN;
  const upcoming = E.isUpcoming(s, task, now);

  let primary: { label: string; onClick: () => void } | null = null;
  if (isWorker && task.workerId === me.id) {
    if (task.state === 'assigned') primary = { label: t('acknowledge'), onClick: () => act((st, u) => E.acknowledgeTask(st, u, task.id), 'Task acknowledged') };
    else if (task.state === 'acknowledged') primary = { label: t('start'), onClick: () => { const r = act((st, u) => E.startTask(st, u, task.id), 'Collection started'); if (r.ok) nav.push({ kind: 'checklist', id: task.id }); } };
    else if (task.state === 'in_progress') {
      const ready = !E.missingOutcomes(task).length && task.cleanliness;
      primary = ready ? { label: t('review'), onClick: () => nav.push({ kind: 'review', id: task.id }) } : { label: t('continue'), onClick: () => nav.push({ kind: 'checklist', id: task.id }) };
    }
  }
  if (me.role === 'contractor') {
    if (task.state === 'new') primary = { label: 'Review and assign', onClick: () => setSheet('assign') };
    else if (task.state === 'blocked') primary = { label: 'Resolve block', onClick: () => setSheet('unblock') };
    else if (task.state === 'completed' && !task.reviewedAt && !task.followUpId) primary = { label: 'Close as reviewed', onClick: () => act((st, u) => E.reviewTask(st, u, task.id), 'Marked as reviewed') };
    else if (task.state === 'partial' && !task.followUpId) primary = { label: 'Create follow-up request', onClick: () => { const r = act((st, u) => { const x = E.createFollowUp(st, u, task.id); return typeof x === 'string' ? x : null; }, 'Follow-up request created'); if (r.ok) nav.replace({ kind: 'task', id: getState().tasks.find((x) => x.id === id)!.followUpId! }); } };
  }
  if (me.role === 'official' && E.isActive(task)) primary = { label: 'Flag for follow-up', onClick: () => setSheet('flag') };

  const steps: { label: string; at?: number; warn?: boolean; extra?: string }[] = [
    { label: upcoming ? `Scheduled for ${fmtDateTime(task.scheduledFor)}` : 'Request created', at: task.createdAt },
    { label: task.workerId ? `Assigned to ${E.userName(s, task.workerId)}` : 'Waiting for assignment', at: task.assignedAt },
    { label: 'Acknowledged', at: task.acknowledgedAt, warn: !task.acknowledgedAt && E.isAckOverdue(s, task, now), extra: task.acknowledgedAt ? `${fmtDur((task.acknowledgedAt - E.taskBase(task)) / E.MIN)} after request` : undefined },
    { label: 'Collection started', at: task.startedAt },
    { label: `Bin outcomes recorded (${Object.keys(task.outcomes).length}/${task.binIds.length})`, at: Object.values(task.outcomes).reduce<number | undefined>((m, o) => Math.max(m ?? 0, o.at), undefined) },
    { label: task.state === 'partial' ? 'Partially completed — follow-up required' : task.state === 'cancelled' ? 'Cancelled' : 'Completed', at: task.completedAt ?? task.cancelledAt, warn: E.isOverdue(s, task, now), extra: task.completedAt ? `${fmtDur((task.completedAt - E.taskBase(task)) / E.MIN)} after request` : undefined },
  ];

  return (
    <>
      <AppBar back title={c.name} sub={task.id} right={<BellButton />} />
      <div className={`screen screen-pad stack-lg ${primary ? 'has-sticky' : ''}`}>
        <div>
          <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
            <PriorityPill p={task.priority} /><StatePill st={task.state} /><OverduePills task={task} /><SourceTag src={task.source} />
            {task.flagged && <span className="pill s-info"><Flag size={13} />Flagged by oversight</span>}
          </div>
          <h1 className="h-screen">{task.binIds.length === 1 ? E.getBin(s, task.binIds[0])?.label : c.name}</h1>
          <div className="muted small" style={{ marginTop: 4 }}>{E.getArea(s, c.areaId)?.name} · {c.id}{task.binIds.length === 1 ? ` · ${task.binIds[0]}` : ''}</div>
        </div>
        <div className="card">
          <div className="label">{t('reason')}</div>
          <div style={{ marginTop: 4, fontWeight: 520 }}>{task.reason}</div>
          {task.followUpOf && <button className="link" onClick={() => nav.push({ kind: 'task', id: task.followUpOf })}>Follow-up of {task.followUpOf} <ChevronRight size={14} style={{ verticalAlign: -2 }} /></button>}
          {task.followUpId && <button className="link" onClick={() => nav.push({ kind: 'task', id: task.followUpId })}>Follow-up request: {task.followUpId} <ChevronRight size={14} style={{ verticalAlign: -2 }} /></button>}
          <div className="divider" />
          <KV rows={[
            [t('requestGenerated'), fmtDateTime(task.createdAt)],
            [t('target'), upcoming ? fmtDateTime(E.deadline(s, task)) : E.isActive(task) ? <span style={{ color: remaining < 0 ? 'var(--critical)' : undefined }}>{fmtTime(E.deadline(s, task))} · {remaining >= 0 ? `${fmtDur(remaining)} left` : `${fmtDur(-remaining)} over`}</span> : fmtTime(E.deadline(s, task))],
            ...(E.isActive(task) && !upcoming ? [['Elapsed', fmtDur(elapsed)] as [string, string]] : []),
            ['Responsible', `${E.getContractor(s, task.contractorId)?.name}`],
            ['Assigned to', task.workerId ? E.userName(s, task.workerId) : 'Not yet assigned'],
          ]} />
          {task.blockedReason && <div style={{ marginTop: 10 }}><Banner tone="critical">Blocked: {task.blockedReason}</Banner></div>}
        </div>

        <Section title={`${t('assignedBins')} (${task.binIds.length})`}>
          <div className="list">
            {task.binIds.map((bid) => {
              const b = E.getBin(s, bid);
              if (!b) return null;
              const o = task.outcomes[bid];
              return (
                <BinRow key={bid} b={b} onClick={() => nav.push({ kind: 'bin', id: bid })} right={o ? <OutcomePill o={o.outcome} /> : task.triggerBinIds.includes(bid) ? <span className="pill s-high xs">Trigger</span> : undefined} />
              );
            })}
          </div>
        </Section>

        {(task.cleanliness || Object.keys(task.outcomes).length > 0) && (
          <Section title="Recorded outcomes">
            <div className="card">
              <KV rows={[
                ...task.binIds.filter((b) => task.outcomes[b]).map((b) => [b, <span>{OUTCOME_LABEL[task.outcomes[b].outcome]}{task.outcomes[b].reason ? ` · ${REASON_LABEL[task.outcomes[b].reason!]}` : ''}{task.outcomes[b].note ? ` — “${task.outcomes[b].note}”` : ''}</span>] as [string, React.ReactNode]),
                ...(task.cleanliness ? [['Surrounding area', CLEAN_LABEL[task.cleanliness.status] + (task.cleanliness.note ? ` — “${task.cleanliness.note}”` : '')] as [string, string]] : []),
                ...(task.completionNote ? [['Worker note', task.completionNote] as [string, string]] : []),
              ]} />
              {task.cleanliness?.attachment && <img src={task.cleanliness.attachment.dataUrl} alt="Attached photo of collection area" style={{ width: '100%', borderRadius: 10, marginTop: 10 }} />}
              {!E.isActive(task) && task.binIds.some((b) => E.getBin(s, b)?.awaitingReadingSince) && <div style={{ marginTop: 10 }}><Banner icon={<RefreshCw size={16} />}>Collection reported — awaiting updated reading from monitoring devices.</Banner></div>}
            </div>
          </Section>
        )}

        <Section title="Progress">
          <div className="card">
            <div className="timeline">
              {steps.map((st, i) => (
                <div key={i} className={`tl ${st.at ? 'done' : ''} ${st.warn ? 'warn' : ''}`}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{st.label}</div>
                  <div className="xs muted num">{st.at ? fmtDateTime(st.at) : st.warn ? 'Target exceeded' : 'Pending'}{st.extra ? ` · ${st.extra}` : ''}</div>
                </div>
              ))}
            </div>
            <div className="xs muted">Targets (prototype): acknowledge within {s.settings.ackTargetMin} min, complete within {s.settings.completionTargetMin} min.</div>
          </div>
        </Section>

        {me.role === 'contractor' && (
          <div className="stack">
            {['assigned', 'acknowledged', 'blocked'].includes(task.state) && <button className="btn secondary full" onClick={() => setSheet('assign')}>Reassign</button>}
            {E.isActive(task) && <button className="btn secondary full" onClick={() => setSheet('delay')}>Record delay / coordination note</button>}
            {task.state === 'completed' && !task.followUpId && <button className="btn secondary full" onClick={() => act((st, u) => { const x = E.createFollowUp(st, u, task.id); return typeof x === 'string' ? x : null; }, 'Follow-up created')}>Create follow-up request</button>}
            {E.isActive(task) && <button className="btn danger full" onClick={() => setSheet('cancel')}>Cancel request</button>}
          </div>
        )}
        {isWorker && ['acknowledged', 'in_progress'].includes(task.state) && (
          <button className="btn secondary full" onClick={() => setSheet('block')}>{t('markBlocked')}</button>
        )}
        {isWorker && <button className="btn ghost full" onClick={() => nav.push({ kind: 'report', clusterId: c.id, binId: task.binIds.length === 1 ? task.binIds[0] : undefined })}>{t('reportIssue')}</button>}
        {me.role === 'official' && !E.isActive(task) && <button className="btn secondary full" onClick={() => setSheet('flag')}>Add oversight note</button>}

        {(task.delayReasons.length > 0 || task.oversightNotes.length > 0) && (
          <Section title="Notes">
            <div className="list">{[...task.delayReasons.map((n) => ({ ...n, k: 'Coordination' })), ...task.oversightNotes.map((n) => ({ ...n, k: 'Oversight' }))].sort((a, b) => b.at - a.at).map((n, i) => (
              <div key={i} className="li"><div className="grow"><div className="small">{n.text}</div><div className="xs muted">{n.k} · {E.userName(s, n.actorId)} · {fmtDateTime(n.at)}</div></div></div>
            ))}</div>
          </Section>
        )}

        <Section title="Activity history">
          <div className="list">{[...task.history].reverse().map((h, i) => (
            <div key={i} className="li"><div className="grow"><div className="small">{h.text}</div><div className="xs muted">{E.userName(s, h.actorId)} · {fmtDateTime(h.at)}</div></div></div>
          ))}</div>
        </Section>
        {s.issues.some((i) => i.taskId === task.id) && (
          <Section title="Related issues"><IssueList issues={s.issues.filter((i) => i.taskId === task.id)} /></Section>
        )}
      </div>
      {primary && <div className="sticky-cta"><button className="btn primary full" onClick={primary.onClick}>{primary.label}</button></div>}
      {sheet === 'assign' && <AssignSheet task={task} onClose={() => setSheet(null)} />}
      {sheet === 'block' && <TextSheet title={t('markBlocked')} label="What is blocking the task?" cta="Mark blocked" onClose={() => setSheet(null)} onSubmit={(x) => act((st, u) => E.blockTask(st, u, task.id, x), 'Supervisor notified')} />}
      {sheet === 'unblock' && <TextSheet title="Resolve block" label="How was it resolved? The worker can then continue." cta="Return task to worker" onClose={() => setSheet(null)} onSubmit={(x) => act((st, u) => E.returnBlocked(st, u, task.id, x), 'Task returned to worker')} extra={<button className="btn secondary full" onClick={() => setSheet('assign')}>Reassign instead</button>} />}
      {sheet === 'cancel' && <TextSheet title="Cancel request" label="Reason for cancellation (kept in the audit trail)" cta="Cancel request" danger onClose={() => setSheet(null)} onSubmit={(x) => act((st, u) => E.cancelTask(st, u, task.id, x), 'Request cancelled')} />}
      {sheet === 'delay' && <TextSheet title="Delay / coordination note" label="Reason or note" cta="Save note" onClose={() => setSheet(null)} onSubmit={(x) => act((st, u) => E.addDelayReason(st, u, task.id, x), 'Note recorded')} />}
      {sheet === 'flag' && <TextSheet title="Flag for follow-up" label="Oversight note (visible to the contractor)" cta="Flag and save note" onClose={() => setSheet(null)} onSubmit={(x) => act((st, u) => E.flagItem(st, u, 'task', task.id, x), 'Flagged for follow-up')} />}
    </>
  );
}

export const OUTCOME_LABEL = { collected: 'Collected', partial: 'Partially collected', unable: 'Unable to collect', not_required: 'Not required after inspection' } as const;
export const REASON_LABEL = { access: 'Access blocked', capacity: 'Vehicle capacity reached', damaged: 'Bin damaged', unsafe: 'Unsafe conditions', delay: 'Operational delay', other: 'Other' } as const;
export const CLEAN_LABEL = { clean: 'Clean', scattered: 'Scattered waste present', cleaned: 'Cleaning completed', needs_cleaning: 'Additional cleaning required' } as const;
export function OutcomePill({ o }: { o: keyof typeof OUTCOME_LABEL }) {
  const cls = o === 'collected' ? 's-low' : o === 'not_required' ? 's-info' : 's-high';
  return <span className={`pill ${cls}`}>{o === 'collected' && <CheckCircle2 size={13} />}{o === 'not_required' ? 'Not required' : o === 'partial' ? 'Partial' : OUTCOME_LABEL[o]}</span>;
}

function TextSheet({ title, label, cta, onClose, onSubmit, danger, extra }: { title: string; label: string; cta: string; onClose: () => void; onSubmit: (x: string) => { ok: boolean }; danger?: boolean; extra?: React.ReactNode }) {
  const [v, setV] = useState('');
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        <Field label={label}><textarea className="textarea" value={v} onChange={(e) => setV(e.target.value)} autoFocus /></Field>
        <button className={`btn ${danger ? 'danger' : 'primary'} full`} disabled={!v.trim()} onClick={() => { if (onSubmit(v).ok) onClose(); }}>{cta}</button>
        {extra}
      </div>
    </Sheet>
  );
}

function AssignSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  const s = useAppState();
  const act = useAction();
  const c = E.getCluster(s, task.clusterId)!;
  const team = s.users.filter((u) => u.role === 'worker' && u.contractorId === task.contractorId && u.active);
  const eligible = new Set(E.eligibleWorkers(s, task).map((u) => u.id));
  const [sel, setSel] = useState<string>('');
  return (
    <Sheet title={task.workerId ? 'Reassign task' : 'Assign task'} onClose={onClose}>
      <div className="stack">
        <div className="small muted">{c.name} · {task.binIds.length} bin(s) · {task.priority} priority. Only workers of {E.getContractor(s, task.contractorId)?.name} assigned to {E.getArea(s, c.areaId)?.name} can be selected.</div>
        {team.map((w) => {
          const tasks = s.tasks.filter((t) => t.workerId === w.id && E.isActive(t) && !E.isUpcoming(s, t));
          const busy = tasks.find((t) => t.state === 'in_progress');
          const disabled = !eligible.has(w.id) || w.available === false || (w.id === task.workerId && task.state !== 'blocked');
          return (
            <button key={w.id} className={`option ${sel === w.id ? 'on' : ''}`} disabled={disabled} style={{ opacity: disabled ? 0.5 : 1, minHeight: 68 }} onClick={() => setSel(w.id)}>
              <span className="radio" />
              <div className="grow">
                <div>{w.name} <span className="xs muted">· {w.team}</span></div>
                <div className="xs muted" style={{ fontWeight: 500 }}>
                  {w.available === false ? 'Unavailable (off shift)' : w.id === task.workerId ? 'Currently assigned' : `${tasks.length} active task${tasks.length === 1 ? '' : 's'}${busy ? ` · working on ${busy.id}` : ''}`}
                </div>
              </div>
            </button>
          );
        })}
        {sel && s.tasks.some((t) => t.workerId === sel && t.state === 'in_progress') && <Banner tone="warn">This worker is currently in the middle of another collection.</Banner>}
        <button className="btn primary full" disabled={!sel} onClick={() => { if (act((st, u) => E.assignTask(st, u, task.id, sel), `Assigned to ${E.userName(s, sel)}`).ok) onClose(); }}>Confirm assignment</button>
      </div>
    </Sheet>
  );
}

// ======================= ISSUES =======================
const ISSUE_TONE = (i: Issue) => (i.status === 'resolved' ? 's-low' : i.status === 'escalated' ? 's-critical' : E.DEVICE_ISSUES.includes(i.type) ? 's-unknown' : 's-high');
export function IssueList({ issues }: { issues: Issue[] }) {
  const s = useAppState();
  const nav = useNav();
  const now = useNow();
  return (
    <div className="list">
      {issues.map((i) => (
        <button key={i.id} className="li" onClick={() => nav.push({ kind: 'issue', id: i.id })}>
          <div className={`iconbox ${ISSUE_TONE(i)}`}>{E.DEVICE_ISSUES.includes(i.type) ? (i.type === 'low_battery' ? <BatteryLow size={18} /> : <Radio size={18} />) : <Wrench size={18} />}</div>
          <div className="grow">
            <div style={{ fontWeight: 600 }}>{E.ISSUE_LABEL[i.type]}</div>
            <div className="xs muted">{i.binId ?? E.getCluster(s, i.clusterId)?.name} · {i.reportedBy === 'system' ? 'Automated' : E.userName(s, i.reportedBy)} · {fmtAgo(i.createdAt, now)}</div>
          </div>
          <span className={`pill ${i.status === 'resolved' ? 's-low' : i.status === 'escalated' ? 's-critical' : 's-neutral'}`}>{i.flagged && <Flag size={12} />}{i.status.replace('_', ' ')}</span>
        </button>
      ))}
    </div>
  );
}

export function IssueDetail({ id }: { id: string }) {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const act = useAction();
  const i = E.getIssue(s, id);
  const [sheet, setSheet] = useState<null | 'assign' | 'action' | 'resolve' | 'escalate' | 'flag'>(null);
  if (!i || !E.visibleIssues(s, me).some((x) => x.id === id)) return <><AppBar back title="Issue" /><div className="screen screen-pad"><Empty title="Issue not available" /></div></>;
  const c = E.getCluster(s, i.clusterId)!;
  const manage = E.can(me, 'issue.manage') && (me.role === 'admin' || i.contractorId === me.contractorId) && i.status !== 'resolved';
  const labels = { assign: ['Assign maintenance', 'Who is responsible? (team or vendor)', 'Assign'], action: ['Record action', 'What was done?', 'Save action'], resolve: ['Mark resolved', 'How was the fix verified?', 'Mark resolved'], escalate: ['Escalate', 'Why does this need escalation? (municipal oversight is notified)', 'Escalate'], flag: ['Flag for follow-up', 'Oversight note', 'Flag'] } as const;
  return (
    <>
      <AppBar back title={E.ISSUE_LABEL[i.type]} sub={i.id} right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <div className="card">
          <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
            <span className={`pill ${ISSUE_TONE(i)}`}>{i.status.replace('_', ' ')}</span>
            {i.reportedBy === 'system' && <span className="pill s-neutral">Automated device warning</span>}
            {i.type === 'overflow_reported' && <span className="pill s-critical">Reported overflow</span>}
            {i.flagged && <span className="pill s-info"><Flag size={12} />Flagged</span>}
          </div>
          <div style={{ fontWeight: 520 }}>{i.description}</div>
          <div className="divider" />
          <KV rows={[
            ['Location', <button className="link" style={{ padding: 0, minHeight: 0 }} onClick={() => nav.push(i.binId ? { kind: 'bin', id: i.binId } : { kind: 'cluster', id: c.id })}>{i.binId ?? c.name}</button>],
            ['Cluster', c.name], ['Reported by', i.reportedBy === 'system' ? 'Pravah monitoring (automated)' : E.userName(s, i.reportedBy)],
            ['Reported', fmtDateTime(i.createdAt)], ['Responsible contractor', E.getContractor(s, i.contractorId)?.name],
            ...(i.maintenanceAssignee ? [['Maintenance', i.maintenanceAssignee] as [string, string]] : []),
            ...(i.taskId ? [['Related task', <button className="link" style={{ padding: 0, minHeight: 0 }} onClick={() => nav.push({ kind: 'task', id: i.taskId })}>{i.taskId}</button>] as [string, React.ReactNode]] : []),
            ...(i.resolvedAt ? [['Resolved', fmtDateTime(i.resolvedAt)] as [string, string]] : []),
          ]} />
          {i.evidence && <img src={i.evidence.dataUrl} alt="Issue evidence" style={{ width: '100%', borderRadius: 10, marginTop: 10 }} />}
        </div>
        {E.DEVICE_ISSUES.includes(i.type) && i.status !== 'resolved' && <Banner tone="warn">Device problems do not cancel collection responsibilities. Use manual inspection and scheduled collection until monitoring is restored.</Banner>}
        {manage && (
          <div className="stack">
            {i.status === 'open' && <button className="btn secondary full" onClick={() => act((st, u) => E.issueAction(st, u, i.id, 'review', ''), 'Marked under review')}>Mark under review</button>}
            <div className="grid2">
              <button className="btn secondary" onClick={() => setSheet('assign')}>Assign maintenance</button>
              <button className="btn secondary" onClick={() => setSheet('action')}>Record action</button>
            </div>
            <button className="btn primary full" onClick={() => setSheet('resolve')}>Mark resolved after verification</button>
            {i.status !== 'escalated' && <button className="btn danger full" onClick={() => setSheet('escalate')}>Escalate</button>}
          </div>
        )}
        {me.role === 'official' && <button className="btn secondary full" onClick={() => setSheet('flag')}><Flag size={16} />Flag for follow-up</button>}
        <Section title="Issue history">
          <div className="list">{[...i.actions].reverse().map((a, k) => (
            <div key={k} className="li"><div className="grow"><div className="small">{a.text}</div><div className="xs muted">{E.userName(s, a.actorId)} · {fmtDateTime(a.at)}</div></div></div>
          ))}</div>
        </Section>
      </div>
      {sheet && (
        <TextSheet title={labels[sheet][0]} label={labels[sheet][1]} cta={labels[sheet][2]} danger={sheet === 'escalate'} onClose={() => setSheet(null)}
          onSubmit={(x) => sheet === 'flag' ? act((st, u) => E.flagItem(st, u, 'issue', i.id, x), 'Flagged') : act((st, u) => E.issueAction(st, u, i.id, sheet, x), 'Issue updated')} />
      )}
    </>
  );
}

export function IssuesScreen({ title = 'Maintenance & issues', back = true }: { title?: string; back?: boolean }) {
  const s = useAppState();
  const me = useMe()!;
  const [f, setF] = useState<'open' | 'device' | 'reported' | 'escalated' | 'resolved'>('open');
  const all = E.visibleIssues(s, me).sort((a, b) => b.createdAt - a.createdAt);
  const sets = {
    open: all.filter((i) => i.status !== 'resolved'),
    device: all.filter((i) => i.status !== 'resolved' && E.DEVICE_ISSUES.includes(i.type)),
    reported: all.filter((i) => i.status !== 'resolved' && !E.DEVICE_ISSUES.includes(i.type)),
    escalated: all.filter((i) => i.status === 'escalated' || (i.flagged && i.status !== 'resolved')),
    resolved: all.filter((i) => i.status === 'resolved'),
  };
  return (
    <>
      <AppBar back={back} title={title} right={<BellButton />} />
      <div className="screen screen-pad stack">
        <Chips value={f} onChange={setF} options={[
          { v: 'open', label: 'Open', count: sets.open.length }, { v: 'device', label: 'Device warnings', count: sets.device.length },
          { v: 'reported', label: 'Reported problems', count: sets.reported.length }, { v: 'escalated', label: 'Escalated / flagged', count: sets.escalated.length },
          { v: 'resolved', label: 'Resolved', count: sets.resolved.length },
        ]} />
        {sets[f].length ? <IssueList issues={sets[f]} /> : <Empty title="Nothing here" />}
      </div>
    </>
  );
}

// ======================= REPORT ISSUE =======================
const WORKER_TYPES: IssueType[] = ['bin_damage', 'access', 'sensor_problem', 'surrounding_waste', 'vehicle', 'other'];
const MAINT_TYPES: IssueType[] = ['sensor_offline', 'inaccurate', 'low_battery', 'bin_damage', 'cleaning_required', 'calibration', 'replacement_required', 'access', 'overflow_reported', 'other'];
export function ReportIssue({ clusterId, binId }: { clusterId?: string; binId?: string }) {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const t = useT();
  const act = useAction();
  const clusters = E.visibleClusters(s, me);
  const [cid, setCid] = useState(clusterId ?? clusters[0]?.id ?? '');
  const [bid, setBid] = useState(binId ?? '');
  const [type, setType] = useState<IssueType | ''>('');
  const [desc, setDesc] = useState('');
  const [ev, setEv] = useState<{ name: string; dataUrl: string }>();
  const [err, setErr] = useState('');
  const types = me.role === 'worker' ? WORKER_TYPES : MAINT_TYPES;
  const label = (x: IssueType) => (me.role === 'worker' && (WORKER_TYPES as string[]).includes(x) ? t(`i_${x}` as TKey) : E.ISSUE_LABEL[x]);
  return (
    <>
      <AppBar back title={me.role === 'worker' ? t('reportIssue') : 'Create maintenance record'} />
      <div className="screen screen-pad no-nav stack-lg">
        <Field label={t('whichLocation')}>
          <select className="select" value={cid} onChange={(e) => { setCid(e.target.value); setBid(''); }}>
            {clusters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label={t('whichBin')}>
          <select className="select" value={bid} onChange={(e) => setBid(e.target.value)}>
            <option value="">Whole cluster / not bin-specific</option>
            {E.clusterBins(s, cid).map((b) => <option key={b.id} value={b.id}>{b.label} ({b.id})</option>)}
          </select>
        </Field>
        <div>
          <div className="label" style={{ marginBottom: 8, color: 'var(--text)', fontWeight: 560, fontSize: 13.5 }}>{t('whatProblem')}</div>
          <div className="stack">{types.map((x) => (
            <button key={x} className={`option ${type === x ? 'on' : ''}`} onClick={() => setType(x)}><span className="radio" />{label(x)}</button>
          ))}</div>
        </div>
        <Field label={t('description')} error={type === 'other' && !desc.trim() && err ? 'Describe the issue' : undefined}>
          <textarea className="textarea" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Optional details" />
        </Field>
        <FileInput value={ev} onChange={setEv} label={t('addPhoto')} />
        {err && <Banner tone="critical">{err}</Banner>}
        <button className="btn primary full" onClick={() => {
          if (!type) { setErr('Choose an issue category.'); return; }
          const r = act((st, u) => { const x = E.reportIssue(st, u, { clusterId: cid, binId: bid || undefined, type, description: desc, evidence: ev }); return typeof x === 'string' ? x : null; }, t('issueSent'));
          if (r.ok) nav.pop(); else setErr((r as { error: string }).error);
        }}>{t('submit')}</button>
      </div>
    </>
  );
}

// ======================= NOTIFICATIONS =======================
export function NotificationsScreen() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const act = useAction();
  const t = useT();
  const [f, setF] = useState('all');
  const all = E.visibleNotifications(s, me).sort((a, b) => b.at - a.at);
  const cats = Array.from(new Set(all.map((n) => n.category)));
  const CAT: Record<string, string> = { request: 'Requests', assignment: 'Assignments', urgent: 'Urgent', delayed_ack: 'Delayed ack.', overdue: 'Overdue', maintenance: 'Maintenance', incomplete: 'Incomplete', service: 'Service updates', config: 'Configuration' };
  const list = all.filter((n) => f === 'all' || (f === 'unread' ? !n.readBy.includes(me.id) : n.category === f));
  const markRead = (ids: string[]) => act((st, u) => { st.notifications.forEach((n) => { if (ids.includes(n.id) && !n.readBy.includes(u.id)) n.readBy.push(u.id); }); return null; });
  return (
    <>
      <AppBar back title={t('notifications')} right={<button className="btn ghost sm" onClick={() => markRead(all.map((n) => n.id))}>{t('markAllRead')}</button>} />
      <div className="screen screen-pad no-nav stack">
        <Chips value={f} onChange={setF} options={[{ v: 'all', label: t('all') }, { v: 'unread', label: 'Unread', count: all.filter((n) => !n.readBy.includes(me.id)).length }, ...cats.map((c) => ({ v: c, label: CAT[c] }))]} />
        {list.length ? (
          <div className="list">{list.map((n) => {
            const unread = !n.readBy.includes(me.id);
            const tone = n.category === 'urgent' || n.category === 'overdue' ? 's-critical' : n.category === 'delayed_ack' || n.category === 'incomplete' ? 's-high' : n.category === 'maintenance' ? 's-unknown' : 's-brand';
            return (
              <button key={n.id} className="li" style={{ background: unread ? '#f7faf5' : undefined }} onClick={() => { markRead([n.id]); if (n.link) nav.push({ kind: n.link.kind, id: n.link.id }); }}>
                <div className={`iconbox ${tone}`}>{n.category === 'urgent' || n.category === 'overdue' || n.category === 'delayed_ack' ? <Clock size={18} /> : n.category === 'maintenance' ? <Wrench size={18} /> : <CheckCircle2 size={18} />}</div>
                <div className="grow">
                  <div style={{ fontWeight: unread ? 700 : 560 }}>{n.title}</div>
                  <div className="small muted" style={{ lineHeight: 1.35 }}>{n.body}</div>
                  <div className="xs muted" style={{ marginTop: 2 }}>{fmtAgo(n.at, now)} · {CAT[n.category]}</div>
                </div>
                {unread && <span style={{ width: 9, height: 9, borderRadius: 5, background: 'var(--info)', flex: 'none' }} aria-label="Unread" />}
              </button>
            );
          })}</div>
        ) : <Empty title="No notifications" />}
        <div className="xs muted">In-app notifications only. Push notifications are not implemented in this prototype.</div>
      </div>
    </>
  );
}

// ======================= MAP (schematic) =======================
type MapFilter = 'all' | 'low' | 'medium' | 'high' | 'critical' | 'unknown';
export function SchematicMap({ clusterIds, onBin, onCluster }: { clusterIds: string[]; onBin: (id: string) => void; onCluster: (id: string) => void }) {
  const s = useAppState();
  const now = useNow();
  const [f, setF] = useState<MapFilter>('all');
  const areaIds = Array.from(new Set(clusterIds.map((id) => E.getCluster(s, id)!.areaId)));
  const [area, setArea] = useState(areaIds[0]);
  const cs = clusterIds.map((id) => E.getCluster(s, id)!).filter((c) => c.areaId === area);
  const COLORS: Record<string, string> = { low: 'var(--low)', medium: 'var(--medium-raw)', high: 'var(--high-raw)', critical: 'var(--critical)', unknown: 'var(--unknown-raw)' };
  const W = 350, H = 320;
  const regions = cs.map((c, i) => {
    const cols = cs.length > 2 ? 2 : cs.length;
    const rw = (W - 30) / cols, rh = cs.length > 2 ? (H - 40) / 2 : H - 40;
    return { c, x: 15 + (i % cols) * rw, y: 20 + Math.floor(i / cols) * rh, w: rw - 10, h: rh - 10 };
  });
  return (
    <div className="stack">
      {areaIds.length > 1 && <Seg value={area} onChange={setArea} options={areaIds.map((a) => ({ v: a, label: E.getArea(s, a)?.name }))} />}
      <Chips value={f} onChange={setF} options={[{ v: 'all', label: 'All' }, { v: 'low', label: 'Low' }, { v: 'medium', label: 'Medium' }, { v: 'high', label: 'Collection required' }, { v: 'critical', label: 'Critical' }, { v: 'unknown', label: 'Offline / unknown' }]} />
      <div className="card" style={{ padding: 8 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Illustrative neighbourhood map with demo collection points. Use the list view for an accessible alternative.">
          <rect width={W} height={H} rx="10" fill="#f1f4ee" />
          {/* schematic roads and blocks */}
          <path d={`M0 ${H * 0.52} L${W} ${H * 0.46}`} stroke="#fff" strokeWidth="14" />
          <path d={`M${W * 0.5} 0 L${W * 0.47} ${H}`} stroke="#fff" strokeWidth="12" />
          <path d={`M0 ${H * 0.15} Q ${W * 0.4} ${H * 0.2} ${W} ${H * 0.1}`} stroke="#fff" strokeWidth="7" fill="none" />
          <path d={`M${W * 0.15} ${H} Q ${W * 0.2} ${H * 0.7} ${W * 0.05} ${H * 0.55}`} stroke="#fff" strokeWidth="6" fill="none" />
          {Array.from({ length: 18 }).map((_, i) => (
            <rect key={i} x={12 + (i % 6) * 57 + ((i * 7) % 11)} y={24 + Math.floor(i / 6) * 100 + ((i * 13) % 17)} width={30 + ((i * 5) % 14)} height={22 + ((i * 3) % 12)} rx="3" fill="#e3e8df" />
          ))}
          {regions.map(({ c, x, y, w, h }) => {
            const bins = E.clusterBins(s, c.id);
            const ev = E.evaluate(s, c.id, now);
            return (
              <g key={c.id}>
                <rect x={x} y={y} width={w} height={h} rx="14" fill={ev.demand ? 'rgba(198,124,56,0.08)' : 'rgba(36,99,77,0.05)'} stroke={ev.demand ? 'var(--high-raw)' : '#9fb5a5'} strokeDasharray="5 4" />
                <g role="button" tabIndex={0} aria-label={`Open ${c.name}`} onClick={() => onCluster(c.id)} onKeyDown={(e) => e.key === 'Enter' && onCluster(c.id)} style={{ cursor: 'pointer' }}>
                  <rect x={x + 8} y={y + 8} width={Math.min(w - 16, c.id.length * 7.4 + 64)} height="22" rx="6" fill="#fff" stroke="var(--border)" />
                  <text x={x + 16} y={y + 23} fontSize="11.5" fontWeight="650" fill="var(--brand-dark)">{c.id} · {ev.highIds.length}/{ev.total}</text>
                </g>
                {bins.map((b, i) => {
                  const st = E.binStatus(s, b, now);
                  const col = i % 3, row = Math.floor(i / 3);
                  const bx = x + 30 + col * ((w - 60) / 2) + ((i * 7) % 9) - 4;
                  const by = y + 52 + row * Math.min(48, (h - 70) / Math.max(1, Math.ceil(bins.length / 3) - 1 || 1)) + ((i * 5) % 7);
                  const dim = f !== 'all' && f !== st;
                  return (
                    <g key={b.id} role="button" tabIndex={0} aria-label={`${b.id} ${b.label}: ${st === 'unknown' ? 'status unknown' : `${b.fill}%`}`} onClick={() => onBin(b.id)} onKeyDown={(e) => e.key === 'Enter' && onBin(b.id)} style={{ cursor: 'pointer', opacity: dim ? 0.18 : 1 }}>
                      <circle cx={bx} cy={by} r="15" fill="#fff" stroke={COLORS[st]} strokeWidth="3" strokeDasharray={st === 'unknown' ? '4 3' : undefined} />
                      <text x={bx} y={by + 4} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={COLORS[st]}>{st === 'unknown' ? '?' : b.fill}</text>
                      {st === 'critical' && <text x={bx + 12} y={by - 9} fontSize="13" fontWeight="800" fill="var(--critical)">!</text>}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
        <div className="legend" style={{ padding: '6px 6px 2px' }}>
          <span><i style={{ background: 'var(--low)' }} />Low</span><span><i style={{ background: 'var(--medium-raw)' }} />Medium</span>
          <span><i style={{ background: 'var(--high-raw)' }} />Collection required</span><span><i style={{ background: 'var(--critical)' }} />Critical (!)</span>
          <span><i style={{ background: 'var(--unknown-raw)' }} />Offline / unknown (?)</span>
        </div>
      </div>
      <div className="xs muted row"><MapPin size={14} />Illustrative neighbourhood map — demo locations. Not surveyed positions. Numbers show estimated fill %.</div>
    </div>
  );
}

export function ClusterCard({ id, onClick }: { id: string; onClick: () => void }) {
  const s = useAppState();
  const now = useNow();
  const c = E.getCluster(s, id)!;
  const ev = E.evaluate(s, id, now);
  const active = s.tasks.filter((t) => t.clusterId === id && E.isActive(t) && !E.isUpcoming(s, t, now)).length;
  const issues = s.issues.filter((i) => i.clusterId === id && i.status !== 'resolved').length;
  const last = s.tasks.filter((t) => t.clusterId === id && t.completedAt).reduce((m, t) => Math.max(m, t.completedAt!), 0);
  return (
    <button className="card tap" onClick={onClick}>
      <div className="row between">
        <div><div className="h-card">{c.name}</div><div className="xs muted">{c.id} · {c.team}</div></div>
        {ev.criticalIds.length ? <span className="pill s-critical"><AlertTriangle size={13} />Critical</span> : ev.demand ? <span className="pill s-high">Demand</span> : ev.coverage !== 'full' ? <span className="pill s-unknown">Coverage gap</span> : <span className="pill s-low">Monitoring</span>}
      </div>
      <div className="grid3" style={{ marginTop: 10, gap: 6 }}>
        {[[`${ev.total}`, 'bins'], [`${ev.highIds.length}`, 'at threshold'], [`${ev.criticalIds.length}`, 'critical'], [`${ev.unknown}`, 'offline/unknown'], [`${active}`, 'active requests'], [`${issues}`, 'open issues']].map(([v, l]) => (
          <div key={l}><div className="num" style={{ fontWeight: 700, fontSize: 18 }}>{v}</div><div className="xs muted">{l}</div></div>
        ))}
      </div>
      <div className="xs muted" style={{ marginTop: 8 }}>Latest collection: {last ? fmtDateTime(last) : '—'}</div>
    </button>
  );
}

export function LocationsScreen({ mode }: { mode: 'bins' | 'clusters' }) {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const t = useT();
  const [view, setView] = useState<'list' | 'map'>('list');
  const [f, setF] = useState<MapFilter>('all');
  const clusters = E.visibleClusters(s, me);
  return (
    <>
      <AppBar title={t('locations')} sub={`${clusters.length} clusters · ${clusters.reduce((n, c) => n + E.clusterBins(s, c.id).length, 0)} bins`} right={<BellButton />} />
      <div className="screen screen-pad stack">
        <Seg value={view} onChange={setView} options={[{ v: 'list', label: t('list') }, { v: 'map', label: t('map') }]} />
        {view === 'map' ? (
          <SchematicMap clusterIds={clusters.map((c) => c.id)} onBin={(id) => nav.push({ kind: 'bin', id })} onCluster={(id) => nav.push({ kind: 'cluster', id })} />
        ) : mode === 'clusters' ? (
          <div className="stack">{clusters.map((c) => <ClusterCard key={c.id} id={c.id} onClick={() => nav.push({ kind: 'cluster', id: c.id })} />)}</div>
        ) : (
          <>
            <Chips value={f} onChange={setF} options={[{ v: 'all', label: t('all') }, { v: 'critical', label: t('critical') }, { v: 'high', label: t('high') }, { v: 'medium', label: t('medium') }, { v: 'low', label: t('low') }, { v: 'unknown', label: t('unknown') }]} />
            {clusters.map((c) => {
              const bins = E.clusterBins(s, c.id).filter((b) => f === 'all' || E.binStatus(s, b, now) === f);
              if (!bins.length) return null;
              return (
                <Section key={c.id} title={c.name} action={<button className="link" onClick={() => nav.push({ kind: 'cluster', id: c.id })}>Cluster</button>}>
                  <div className="list">{bins.map((b) => <BinRow key={b.id} b={b} onClick={() => nav.push({ kind: 'bin', id: b.id })} />)}</div>
                </Section>
              );
            })}
          </>
        )}
      </div>
    </>
  );
}

// ======================= SERVICE HISTORY =======================
const EMBEDDED = (() => { try { return window.self !== window.top; } catch { return true; } })();
export function ServiceHistory({ exportable, title = 'Service history' }: { exportable?: boolean; title?: string }) {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  const now = useNow();
  const toast = useToast();
  const [range, setRange] = useState<'1' | '7' | '14' | 'all'>('7');
  const [cl, setCl] = useState('all');
  const [wk, setWk] = useState('all');
  const [src, setSrc] = useState('all');
  const [out, setOut] = useState('all');
  const [ctr, setCtr] = useState('all');
  const clusters = E.visibleClusters(s, me);
  const all = E.visibleTasks(s, me).filter((t) => !E.isUpcoming(s, t, now));
  const from = range === 'all' ? 0 : now - Number(range) * 24 * 60 * E.MIN;
  const scoped = all.filter((t) => E.taskBase(t) >= from && (cl === 'all' || t.clusterId === cl) && (wk === 'all' || t.workerId === wk) && (src === 'all' || t.source === src) && (ctr === 'all' || t.contractorId === ctr));
  const finished = scoped.filter((t) => !E.isActive(t)).filter((t) => out === 'all' || t.state === out).sort((a, b) => (b.completedAt ?? b.cancelledAt ?? 0) - (a.completedAt ?? a.cancelledAt ?? 0));
  const m = E.taskMetrics(s, scoped, now);
  const workers = Array.from(new Set(all.map((t) => t.workerId).filter(Boolean))) as string[];
  const buildCsv = () => {
    const rows = [['task_id', 'source', 'priority', 'cluster', 'area', 'contractor', 'worker', 'state', 'created', 'acknowledged', 'completed', 'ack_min', 'completion_min', 'bins', 'bins_unresolved', 'cleanliness', 'data_origin']];
    for (const t of finished) {
      const c = E.getCluster(s, t.clusterId)!;
      rows.push([t.id, t.source, t.priority, c.id, E.getArea(s, c.areaId)?.name ?? '', E.getContractor(s, t.contractorId)?.name ?? '', E.userName(s, t.workerId), t.state,
        new Date(t.createdAt).toISOString(), t.acknowledgedAt ? new Date(t.acknowledgedAt).toISOString() : '', t.completedAt ? new Date(t.completedAt).toISOString() : '',
        t.acknowledgedAt ? String(Math.round((t.acknowledgedAt - E.taskBase(t)) / E.MIN)) : '', t.completedAt ? String(Math.round((t.completedAt - E.taskBase(t)) / E.MIN)) : '',
        String(t.binIds.length), String(t.binIds.filter((b) => t.outcomes[b] && !['collected', 'not_required'].includes(t.outcomes[b].outcome)).length), t.cleanliness?.status ?? '', t.seed ? 'seeded demo history' : 'this demo session']);
    }
    return rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
  };
  const copyCsv = async () => {
    try { await navigator.clipboard.writeText(buildCsv()); toast(`Copied ${finished.length} records as CSV`); }
    catch { toast('Copy was blocked by this browser. Use Download instead.', 'error'); }
  };
  const exportCsv = () => {
    const csv = buildCsv();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `pravah-collection-records-demo.csv`;
    a.click();
    toast(`Exported ${finished.length} records (CSV)`);
  };
  return (
    <>
      <AppBar back title={title} right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <div className="stack">
          <Seg value={range} onChange={setRange} options={[{ v: '1', label: '24 h' }, { v: '7', label: '7 days' }, { v: '14', label: '14 days' }, { v: 'all', label: 'All' }]} />
          <div className="grid2">
            <select className="select" aria-label="Cluster" value={cl} onChange={(e) => setCl(e.target.value)}><option value="all">All clusters</option>{clusters.map((c) => <option key={c.id} value={c.id}>{c.id}</option>)}</select>
            {me.role === 'official' ? (
              <select className="select" aria-label="Contractor" value={ctr} onChange={(e) => setCtr(e.target.value)}><option value="all">All contractors</option>{s.contractors.filter((c) => c.areaIds.some((a) => me.areaIds.includes(a))).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            ) : (
              <select className="select" aria-label="Worker" value={wk} onChange={(e) => setWk(e.target.value)}><option value="all">All workers</option>{workers.map((w) => <option key={w} value={w}>{E.userName(s, w)}</option>)}</select>
            )}
            <select className="select" aria-label="Request type" value={src} onChange={(e) => setSrc(e.target.value)}><option value="all">All request types</option><option value="scheduled">Scheduled</option><option value="demand">Demand-triggered</option><option value="urgent">Urgent bin</option><option value="timed">Waiting-time safeguard</option><option value="manual">Manual</option></select>
            <select className="select" aria-label="Outcome" value={out} onChange={(e) => setOut(e.target.value)}><option value="all">All outcomes</option><option value="completed">Completed</option><option value="partial">Partially completed</option><option value="cancelled">Cancelled</option></select>
          </div>
        </div>
        <div className="grid2">
          <Stat value={m.completed} label="Completed tasks" />
          <Stat value={m.partial} label="Partially completed" tone={m.partial ? 'warn' : undefined} />
          <Stat value={fmtDur(m.avgAckMin)} label={`Avg. acknowledgement (n=${m.ackN})`} />
          <Stat value={fmtDur(m.avgCompleteMin)} label={`Avg. completion (n=${m.doneN})`} />
          <Stat value={m.unresolved} label="Unresolved (active)" tone={m.unresolved ? 'warn' : undefined} />
          <Stat value={m.overdueNow + m.lateFinished} label="Overdue / finished late" tone={m.overdueNow ? 'alert' : undefined} />
        </div>
        <div className="xs muted">Calculated from {scoped.length} recorded requests ({scoped.filter((t) => t.seed).length} seeded history, {scoped.filter((t) => !t.seed).length} from this demo). Times measured from request creation (or scheduled time).</div>
        {exportable && (
          <div className={EMBEDDED ? '' : 'grid2'}>
            {!EMBEDDED && <button className="btn secondary" onClick={exportCsv} disabled={!finished.length}><Download size={17} />Download CSV</button>}
            <button className={`btn secondary ${EMBEDDED ? 'full' : ''}`} onClick={copyCsv} disabled={!finished.length}>Copy {finished.length} records as CSV</button>
          </div>
        )}
        {exportable && EMBEDDED && <div className="xs muted">File downloads are not available in this embedded preview. Copy, then paste into a spreadsheet. Open docs/index.html directly to download a file.</div>}
        <Section title={`Records (${finished.length})`}>
          {finished.length ? <div className="stack">{finished.slice(0, 40).map((t) => <TaskCard key={t.id} task={t} onClick={() => nav.push({ kind: 'task', id: t.id })} showWorker />)}</div> : <Empty title="No records match these filters" />}
          {finished.length > 40 && <div className="xs muted" style={{ marginTop: 8 }}>Showing 40 most recent. Narrow the filters{exportable ? ' or export CSV' : ''} to see more.</div>}
        </Section>
      </div>
    </>
  );
}

// ======================= PROFILE =======================
const ROLE_KEY: Record<Role, TKey> = { worker: 'roleWorker', contractor: 'roleContractor', official: 'roleOfficial', admin: 'roleAdmin' };
const HELP: Record<Role, string[]> = {
  worker: ['Today shows your next collection. Tap it to open the task.', 'Acknowledge → Start collection → record each bin → record the surrounding area → confirm.', 'If you cannot continue, mark the task blocked so your supervisor can help.', 'Use “Report an issue” for damaged bins, blocked access or sensor problems.'],
  contractor: ['Requests are generated by monitoring rules or created manually.', 'Assign each request to an available worker in your area.', 'Watch acknowledgement and completion targets; record delay reasons.', 'Review partial collections and resolve maintenance issues after verification.'],
  official: ['Overview shows unresolved and overdue requests across your wards.', 'Performance compares contractors using recorded events only.', 'Flag records for follow-up and record planning recommendations.', 'Observations are decision support, not automatic policy decisions.'],
  admin: ['Use the Simulator to change readings and trigger the collection logic.', 'Scenario presets and the demo clock help run the jury demonstration.', 'Settings change real system behaviour (thresholds, targets).', 'Reset demo restores the seeded starting point after confirmation.'],
};
export function ProfileScreen({ back }: { back?: boolean }) {
  const s = useAppState();
  const me = useMe()!;
  const se = useSession();
  const t = useT();
  const [confirm, setConfirm] = useState<User | null>(null);
  const [out, setOut] = useState(false);
  const accounts = s.users.filter((u) => u.active && ['worker@pravah.demo', 'contractor@pravah.demo', 'contractor2@pravah.demo', 'official@pravah.demo', 'admin@pravah.demo'].includes(u.id));
  return (
    <>
      <AppBar back={back} title={t('profile')} right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <div className="card row">
          <div className="avatar" style={{ width: 52, height: 52, fontSize: 17 }}>{initials(me.name)}</div>
          <div className="grow">
            <div className="h-card">{me.name}</div>
            <div className="small muted">{t(ROLE_KEY[me.role])} · <span className="mono">{me.id}</span></div>
          </div>
        </div>
        <div className="card">
          <KV rows={[
            [t('role'), t(ROLE_KEY[me.role])],
            [t('area'), me.areaIds.map((a) => E.getArea(s, a)?.name).join(', ') || 'All (system)'],
            ...(me.contractorId ? [[t('contractor'), E.getContractor(s, me.contractorId)?.name] as [string, string | undefined]] : []),
            ...(me.team ? [['Team', me.team] as [string, string]] : []),
          ]} />
        </div>
        <Section title={t('language')}>
          <Seg value={se.lang} onChange={(l: Lang) => setSession({ lang: l })} options={(['en', 'hi', 'mr'] as Lang[]).map((l) => ({ v: l, label: LANG_NAMES[l] }))} />
          <div className="xs muted" style={{ marginTop: 6 }}>Hindi and Marathi cover the worker screens, navigation and sign-in. Other screens currently fall back to English.</div>
        </Section>
        <Section title={t('help')}>
          <div className="card small stack">{HELP[me.role].map((h, i) => <div key={i} className="row" style={{ alignItems: 'flex-start' }}><HelpCircle size={16} className="muted" style={{ flex: 'none', marginTop: 2 }} />{h}</div>)}</div>
        </Section>
        <Section title={t('switchAccount')}>
          <div className="demo-label" style={{ marginBottom: 8 }}>Demo only — not available in a real deployment</div>
          <div className="list">{accounts.filter((u) => u.id !== me.id).map((u) => (
            <button key={u.id} className="li" onClick={() => setConfirm(u)}>
              <div className="avatar">{initials(u.name)}</div>
              <div className="grow"><div style={{ fontWeight: 600 }}>{t(ROLE_KEY[u.role])}</div><div className="xs muted">{u.name} · {u.areaIds.map((a) => E.getArea(s, a)?.name).join(', ')}</div></div>
              <ChevronRight size={18} className="muted" />
            </button>
          ))}</div>
          <div className="xs muted" style={{ marginTop: 6 }}>All tasks, readings, issues and history are kept when switching.</div>
        </Section>
        <Section title="Demo data">
          <div className="card small">
            {persistence.available
              ? 'Single-device demonstration: data is saved in this browser (local storage) and survives refresh. Other devices do not share this data — a live backend is future work.'
              : 'This preview cannot save to browser storage. Data is kept while the page stays open, and is lost on refresh.'}
          </div>
        </Section>
        <button className="btn danger full" onClick={() => setOut(true)}><LogOut size={17} />{t('signOut')}</button>
      </div>
      {confirm && <Confirm title={`Switch to ${t(ROLE_KEY[confirm.role])}?`} body={`You will continue as ${confirm.name}. Demo data stays as it is.`} confirm="Switch" onConfirm={() => setSession({ userId: confirm.id })} onClose={() => setConfirm(null)} />}
      {out && <Confirm title={t('signOut')} body="Your session ends. Demo data is kept." confirm={t('signOut')} onConfirm={() => setSession({ userId: null })} onClose={() => setOut(false)} />}
    </>
  );
}

// Administrator experience: configuration, infrastructure, users and the sensor simulator.
import { useEffect, useMemo, useState } from 'react';
import { Activity, ChevronRight, Clock, FastForward, Pencil, Plus, RotateCcw, Sliders, Zap } from 'lucide-react';
import type { Connection, Role, Settings, User } from '../logic/types';
import * as E from '../logic/engine';
import { persistence, resetDemo, useAppState, useMe } from '../logic/store';
import {
  AppBar, Banner, BellButton, Chips, Confirm, Empty, Field, KV, Section, Seg, Sheet, SimBanner, Stat, StatusPill, fmtAgo, fmtDateTime, fmtTime,
  useAction, useNav, useNow, useToast,
} from '../ui/kit';

export function AdminOverview() {
  const s = useAppState();
  const nav = useNav();
  const now = useNow();
  const bins = s.bins.filter((b) => !b.archived);
  const byRole = (r: Role) => s.users.filter((u) => u.role === r && u.active).length;
  const offline = bins.filter((b) => b.connection !== 'online' || !E.isReadingValid(s, b, now));
  const active = s.tasks.filter((t) => E.isActive(t) && !E.isUpcoming(s, t, now));
  const recent = [...s.activity].sort((a, b) => b.at - a.at).slice(0, 8);
  return (
    <>
      <AppBar title="Administration" sub="Pravah demo environment" right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <SimBanner />
        <div className="grid3">
          <Stat value={s.areas.filter((a) => !a.archived).length} label="Operational areas" onClick={() => nav.setTab('infrastructure')} />
          <Stat value={s.clusters.filter((c) => !c.archived).length} label="Clusters" onClick={() => nav.setTab('infrastructure')} />
          <Stat value={bins.length} label="Registered bins" onClick={() => nav.setTab('infrastructure')} />
          <Stat value={new Set(bins.map((b) => b.deviceId)).size} label="Monitoring devices" />
          <Stat value={offline.length} label="Offline / no valid reading" tone={offline.length ? 'warn' : undefined} onClick={() => nav.setTab('simulator')} />
          <Stat value={active.length} label="Active requests" />
        </div>
        <Section title="Users by role" action={<button className="link" onClick={() => nav.setTab('users')}>Manage</button>}>
          <div className="card tight"><KV rows={[['Collection workers', byRole('worker')], ['Contractors / supervisors', byRole('contractor')], ['Municipal officials', byRole('official')], ['Administrators', byRole('admin')]]} /></div>
        </Section>
        <Section title="Recent system activity" action={<button className="link" onClick={() => nav.push({ kind: 'activitylog' })}>Activity log</button>}>
          <div className="list">{recent.map((e) => (
            <div key={e.id} className="li"><div className="grow"><div className="small" style={{ fontWeight: 600 }}>{e.type} <span className="muted" style={{ fontWeight: 400 }}>· {e.entity}</span></div><div className="xs muted">{e.details}</div><div className="xs muted">{E.userName(s, e.actorId)} · {fmtAgo(e.at, now)}{e.seed ? ' · seeded' : ''}</div></div></div>
          ))}</div>
        </Section>
        <div className="card small">
          <b>Demo clock:</b> {fmtDateTime(now)} {s.clockOffsetMs ? `(advanced ${Math.round(s.clockOffsetMs / E.MIN)} min)` : '(real time)'}
        </div>
      </div>
    </>
  );
}

// ======================= SIMULATOR =======================
const PRESETS: Record<string, { label: string; desc: string; fills?: number[] }> = {
  A: { label: 'A · Normal operation', desc: 'No demand-triggered request', fills: [25, 35, 45, 50, 60, 30] },
  B: { label: 'B · Cluster collection required', desc: '4 bins ≥ 80% → one cluster request', fills: [92, 85, 88, 82, 45, 30] },
  C: { label: 'C · Critical individual bin', desc: 'One bin at 97% → urgent, no waiting', fills: [97, 35, 40, 50, 30, 25] },
  D: { label: 'D · Sensor unavailable', desc: 'Bins 02 and 05 go offline → unknown + warning' },
  E: { label: 'E · Delayed collection', desc: 'Advance demo clock past targets' },
  F: { label: 'F · Post-collection update', desc: 'Lower readings for bins reported collected' },
};

export function Simulator() {
  const s = useAppState();
  const now = useNow();
  const act = useAction();
  const toast = useToast();
  const clusters = s.clusters.filter((c) => !c.archived);
  const [cid, setCid] = useState('KH-C01');
  const bins = E.clusterBins(s, cid);
  const sig = bins.map((b) => `${b.id}:${b.fill}:${b.connection}`).join('|');
  const [draft, setDraft] = useState<Record<string, { fill: number; connection: Connection }>>({});
  useEffect(() => { setDraft(Object.fromEntries(bins.map((b) => [b.id, { fill: b.fill, connection: b.connection }]))); }, [cid, sig]); // eslint-disable-line
  const [reset, setReset] = useState(false);
  const ev = E.evaluate(s, cid, now);
  const preview = useMemo(() => {
    const vals = bins.filter((b) => (draft[b.id]?.connection ?? b.connection) === 'online').map((b) => draft[b.id]?.fill ?? b.fill);
    return { high: vals.filter((v) => v >= s.settings.highThreshold).length, crit: vals.filter((v) => v >= s.settings.criticalThreshold).length };
  }, [draft, bins, s.settings]);
  const dirty = bins.some((b) => draft[b.id] && (draft[b.id].fill !== b.fill || draft[b.id].connection !== b.connection));
  const apply = (updates: E.ReadingUpdate[], msg: string) => act((st, u) => { if (!E.can(u, 'admin.simulate')) return 'Only administrators can simulate readings.'; E.applyReadings(st, u.id, cid, updates); return null; }, msg);
  const applyDraft = () => apply(bins.map((b) => ({ binId: b.id, fill: draft[b.id]?.fill ?? b.fill, connection: draft[b.id]?.connection ?? b.connection })), 'Readings applied');
  const preset = (k: string) => {
    const p = PRESETS[k];
    if (p.fills) return apply(bins.map((b, i) => ({ binId: b.id, fill: p.fills![i] ?? 20, connection: 'online' as Connection })), `Scenario ${k} applied`);
    if (k === 'D') return apply(bins.map((b, i) => (i === 1 || i === 4 ? { binId: b.id, connection: 'offline' as Connection } : { binId: b.id, fill: b.fill })), 'Scenario D applied');
    if (k === 'F') {
      const aw = bins.filter((b) => b.awaitingReadingSince);
      if (!aw.length) { toast('No bins in this cluster are awaiting a post-collection reading. Complete a collection first.', 'error'); return; }
      return apply(aw.map((b, i) => ({ binId: b.id, fill: 5 + ((i * 3) % 10), connection: 'online' as Connection })), 'Post-collection readings applied');
    }
  };
  const last = s.lastSim && s.lastSim.clusterId === cid ? s.lastSim : null;
  return (
    <>
      <AppBar title="Sensor simulator" sub="Prototype readings — not live hardware" right={<BellButton />} />
      <div className="screen screen-pad has-sticky stack-lg">
        <SimBanner />
        <Field label="Cluster">
          <select className="select" value={cid} onChange={(e) => setCid(e.target.value)}>
            {s.areas.map((a) => (
              <optgroup key={a.id} label={a.name}>{clusters.filter((c) => c.areaId === a.id).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.id})</option>)}</optgroup>
            ))}
          </select>
        </Field>
        <div className="card tight">
          <div className="small"><b>Current:</b> {ev.summary}{ev.criticalIds.length ? ` Critical: ${ev.criticalIds.join(', ')}.` : ''}</div>
          {dirty && <div className="small" style={{ marginTop: 4, color: 'var(--info)' }}><b>After apply:</b> {preview.high} of {bins.length} at {s.settings.highThreshold}%+, {preview.crit} critical (trigger {ev.required}).</div>}
        </div>

        {last && (
          <div className="card" style={{ borderColor: 'var(--info)' }} aria-live="polite">
            <div className="row between"><div className="h-card"><Zap size={16} style={{ verticalAlign: -2 }} /> Event summary</div><span className="xs muted">{fmtTime(last.at)}</span></div>
            <div className="small" style={{ fontWeight: 600, marginTop: 6 }}>{E.getCluster(s, last.clusterId)?.name}</div>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }} className="small">{last.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
            {last.taskIds.length > 0 && <div className="small" style={{ marginTop: 6 }}>Request ID: <b className="mono">{last.taskIds.join(', ')}</b> — now visible to the contractor and municipal oversight.</div>}
          </div>
        )}

        <Section title="Bins">
          <div className="stack">
            {bins.map((b) => {
              const d = draft[b.id] ?? { fill: b.fill, connection: b.connection };
              const st = E.binStatus(s, b, now);
              return (
                <div key={b.id} className="card tight">
                  <div className="row between">
                    <div><div style={{ fontWeight: 600 }}>{b.id}</div><div className="xs muted">{b.label} · read {fmtAgo(b.lastReadingAt, now)}</div></div>
                    <StatusPill status={st} fill={st === 'unknown' ? undefined : b.fill} reason={E.unknownReason(s, b, now)} />
                  </div>
                  <div className="row" style={{ marginTop: 8 }}>
                    <input type="range" min={0} max={100} value={d.fill} disabled={d.connection !== 'online'} aria-label={`${b.id} fill level`}
                      onChange={(e) => setDraft({ ...draft, [b.id]: { ...d, fill: Number(e.target.value) } })} />
                    <input className="input num" style={{ width: 76, minHeight: 40, textAlign: 'right' }} type="number" min={0} max={100} value={d.fill} disabled={d.connection !== 'online'} aria-label={`${b.id} fill percent`}
                      onChange={(e) => setDraft({ ...draft, [b.id]: { ...d, fill: Math.max(0, Math.min(100, Number(e.target.value) || 0)) } })} />
                  </div>
                  <div className="seg" style={{ marginTop: 6 }}>
                    {(['online', 'offline', 'silent'] as Connection[]).map((c) => (
                      <button key={c} className={d.connection === c ? 'on' : ''} onClick={() => setDraft({ ...draft, [b.id]: { ...d, connection: c } })}>{c === 'online' ? 'Online' : c === 'offline' ? 'Offline' : 'Not reporting'}</button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="xs muted" style={{ marginTop: 8 }}>Moving a slider changes nothing until you press Apply readings, so no intermediate requests are generated. Offline / not-reporting devices cannot deliver readings.</div>
        </Section>

        <Section title="Scenario presets">
          <div className="stack">
            {Object.entries(PRESETS).map(([k, p]) => k === 'E' ? (
              <div key={k} className="card tight">
                <div style={{ fontWeight: 600 }}>{p.label}</div><div className="xs muted">{p.desc} (ack {s.settings.ackTargetMin} min, completion {s.settings.completionTargetMin} min, safeguard {s.settings.waitLimitMin} min)</div>
                <div className="row wrap" style={{ marginTop: 8 }}>
                  {[5, 20, 65, 125].map((m) => <button key={m} className="btn secondary sm" onClick={() => act((st, u) => E.advanceClock(st, u, m), `Demo clock +${m} min`)}><FastForward size={15} />+{m} min</button>)}
                </div>
              </div>
            ) : (
              <button key={k} className="card tap row" onClick={() => preset(k)}>
                <div className="grow"><div style={{ fontWeight: 600 }}>{p.label}</div><div className="xs muted">{p.desc}{p.fills ? ` · ${p.fills.join(', ')}%` : ''}</div></div>
                <ChevronRight size={18} className="muted" />
              </button>
            ))}
          </div>
          <div className="xs muted" style={{ marginTop: 8 }}>Presets apply to the selected cluster and keep all previous history.</div>
        </Section>
        <div className="card tight row">
          <Clock size={18} className="muted" />
          <div className="grow small">Demo clock {fmtDateTime(now)}{s.clockOffsetMs ? ` · +${Math.round(s.clockOffsetMs / E.MIN)} min` : ''}</div>
        </div>
        <button className="btn danger full" onClick={() => setReset(true)}><RotateCcw size={17} />Reset demo data</button>
      </div>
      <div className="sticky-cta"><button className="btn primary full" disabled={!dirty} onClick={applyDraft}>{dirty ? 'Apply readings' : 'No changes to apply'}</button></div>
      {reset && <ResetConfirm onClose={() => setReset(false)} />}
    </>
  );
}

function ResetConfirm({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  return <Confirm title="Reset demo data?" danger body="All tasks, readings, issues, users and settings return to the seeded starting scenario. Activity from this session is removed. This cannot be undone." confirm="Reset demo" onConfirm={() => { resetDemo(); toast('Demo reset to the starting scenario'); }} onClose={onClose} />;
}

// ======================= INFRASTRUCTURE =======================
export function Infrastructure() {
  const s = useAppState();
  const nav = useNav();
  const now = useNow();
  const act = useAction();
  const [tab, setTab] = useState<'clusters' | 'bins' | 'areas' | 'contractors'>('bins');
  const [cf, setCf] = useState('all');
  const [edit, setEdit] = useState<null | { kind: 'bin' | 'cluster' | 'area'; isNew: boolean; v: Record<string, string> }>(null);
  const [archive, setArchive] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const save = () => {
    if (!edit) return;
    const v = edit.v;
    const r = act((st, u) => edit.kind === 'bin' ? E.upsertBin(st, u, { id: v.id.trim(), label: v.label, clusterId: v.clusterId, type: v.type, deviceId: v.deviceId.trim() }, edit.isNew)
      : edit.kind === 'cluster' ? E.upsertCluster(st, u, { id: v.id.trim(), name: v.name, areaId: v.areaId, contractorId: v.contractorId, team: v.team, triggerCountOverride: v.trigger ? Number(v.trigger) : undefined }, edit.isNew)
        : E.upsertArea(st, u, { id: v.id.trim(), name: v.name, ward: v.ward }, edit.isNew), 'Saved');
    if (r.ok) { setEdit(null); setErr(''); } else setErr((r as { error: string }).error);
  };
  const F = (k: string, label: string, opts?: { disabled?: boolean; options?: [string, string][]; hint?: string; type?: string }) => edit && (
    <Field label={label} hint={opts?.hint}>
      {opts?.options ? (
        <select className="select" value={edit.v[k] ?? ''} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, [k]: e.target.value } })}>{opts.options.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
      ) : (
        <input className="input" type={opts?.type ?? 'text'} disabled={opts?.disabled} value={edit.v[k] ?? ''} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, [k]: e.target.value } })} />
      )}
    </Field>
  );
  const clusters = s.clusters.filter((c) => !c.archived);
  return (
    <>
      <AppBar title="Infrastructure" sub="Demo areas, clusters, bins and devices" right={<BellButton />} />
      <div className="screen screen-pad stack">
        <Chips value={tab} onChange={setTab} options={[{ v: 'bins', label: 'Bins & devices' }, { v: 'clusters', label: 'Clusters' }, { v: 'areas', label: 'Areas' }, { v: 'contractors', label: 'Contractors' }]} />
        {tab === 'bins' && (
          <>
            <div className="row">
              <select className="select grow" aria-label="Filter by cluster" value={cf} onChange={(e) => setCf(e.target.value)}><option value="all">All clusters</option>{clusters.map((c) => <option key={c.id} value={c.id}>{c.id}</option>)}</select>
              <button className="btn primary" onClick={() => setEdit({ kind: 'bin', isNew: true, v: { id: '', label: '', clusterId: cf === 'all' ? clusters[0].id : cf, type: '660 L community bin', deviceId: '' } })}><Plus size={17} />Bin</button>
            </div>
            <div className="list">
              {s.bins.filter((b) => (cf === 'all' || b.clusterId === cf)).map((b) => (
                <div key={b.id} className="li" style={{ opacity: b.archived ? 0.5 : 1 }}>
                  <button className="grow" style={{ border: 0, background: 'none', textAlign: 'left', padding: 0 }} onClick={() => nav.push({ kind: 'bin', id: b.id })}>
                    <div style={{ fontWeight: 600 }}>{b.id}{b.archived ? ' (archived)' : ''}</div>
                    <div className="xs muted">{b.label} · {b.type}</div>
                    <div className="xs muted mono">{b.deviceId} · {b.connection} · battery {b.battery ?? '—'}%</div>
                  </button>
                  {!b.archived && <StatusPill status={E.binStatus(s, b, now)} />}
                  {!b.archived && <button className="iconbtn" aria-label={`Edit ${b.id}`} onClick={() => setEdit({ kind: 'bin', isNew: false, v: { id: b.id, label: b.label, clusterId: b.clusterId, type: b.type, deviceId: b.deviceId } })}><Pencil size={17} /></button>}
                </div>
              ))}
            </div>
          </>
        )}
        {tab === 'clusters' && (
          <>
            <button className="btn primary full" onClick={() => setEdit({ kind: 'cluster', isNew: true, v: { id: '', name: '', areaId: s.areas[0].id, contractorId: s.contractors[0].id, team: '', trigger: '' } })}><Plus size={17} />New cluster</button>
            <div className="list">{clusters.map((c) => (
              <div key={c.id} className="li">
                <div className="grow"><div style={{ fontWeight: 600 }}>{c.name} <span className="xs muted mono">{c.id}</span></div><div className="xs muted">{E.getArea(s, c.areaId)?.name} · {E.getContractor(s, c.contractorId)?.name} · {c.team} · {E.clusterBins(s, c.id).length} bins · trigger {E.requiredCount(s, c)}{c.triggerCountOverride ? ' (override)' : ''}</div></div>
                <button className="iconbtn" aria-label={`Edit ${c.id}`} onClick={() => setEdit({ kind: 'cluster', isNew: false, v: { id: c.id, name: c.name, areaId: c.areaId, contractorId: c.contractorId, team: c.team, trigger: c.triggerCountOverride ? String(c.triggerCountOverride) : '' } })}><Pencil size={17} /></button>
              </div>
            ))}</div>
          </>
        )}
        {tab === 'areas' && (
          <>
            <button className="btn primary full" onClick={() => setEdit({ kind: 'area', isNew: true, v: { id: '', name: '', ward: '' } })}><Plus size={17} />New operational area</button>
            <div className="list">{s.areas.map((a) => (
              <div key={a.id} className="li"><div className="grow"><div style={{ fontWeight: 600 }}>{a.name} <span className="xs muted mono">{a.id}</span></div><div className="xs muted">{a.city} → {a.ward} → {a.name} · {s.clusters.filter((c) => c.areaId === a.id).length} clusters</div></div>
                <button className="iconbtn" aria-label={`Edit ${a.id}`} onClick={() => setEdit({ kind: 'area', isNew: false, v: { id: a.id, name: a.name, ward: a.ward } })}><Pencil size={17} /></button></div>
            ))}</div>
          </>
        )}
        {tab === 'contractors' && (
          <div className="stack">
            {s.contractors.map((c) => (
              <div key={c.id} className="card">
                <div className="h-card">{c.name}</div>
                <div className="xs muted" style={{ marginBottom: 6 }}>Fictional contractor · {s.users.filter((u) => u.contractorId === c.id && u.role === 'worker').length} workers</div>
                {s.areas.map((a) => (
                  <label key={a.id} className="check"><input type="checkbox" checked={c.areaIds.includes(a.id)} onChange={(e) => act((st, u) => E.setContractorAreas(st, u, c.id, e.target.checked ? [...c.areaIds, a.id] : c.areaIds.filter((x) => x !== a.id)), 'Assignment updated')} />{a.name}</label>
                ))}
              </div>
            ))}
            <div className="xs muted">Collection team assignments are set per cluster (Clusters tab) and per worker (Users).</div>
          </div>
        )}
      </div>
      {edit && (
        <Sheet title={`${edit.isNew ? 'New' : 'Edit'} ${edit.kind}`} onClose={() => { setEdit(null); setErr(''); }}>
          <div className="stack">
            {edit.kind === 'bin' && <>
              {F('id', 'Bin ID', { disabled: !edit.isNew, hint: 'Must be unique, e.g. KH-C01-B07' })}
              {F('label', 'Location label')}
              {F('clusterId', 'Cluster', { options: clusters.map((c) => [c.id, c.name]) })}
              {F('type', 'Bin type')}
              {F('deviceId', 'Monitoring device ID', { hint: 'One device per bin' })}
            </>}
            {edit.kind === 'cluster' && <>
              {F('id', 'Cluster ID', { disabled: !edit.isNew })}
              {F('name', 'Name')}
              {F('areaId', 'Operational area', { options: s.areas.map((a) => [a.id, a.name]) })}
              {F('contractorId', 'Contractor', { options: s.contractors.map((c) => [c.id, c.name]) })}
              {F('team', 'Collection team')}
              {F('trigger', 'Trigger count override (optional)', { type: 'number', hint: `Leave empty to use the global rule (${s.settings.triggerMode === 'count' ? `${s.settings.triggerCount} bins` : `${Math.round(s.settings.triggerProportion * 100)}%`})` })}
            </>}
            {edit.kind === 'area' && <>
              {F('id', 'Area ID', { disabled: !edit.isNew })}
              {F('name', 'Neighbourhood name')}
              {F('ward', 'Municipal ward (label)')}
            </>}
            {err && <Banner tone="critical">{err}</Banner>}
            <button className="btn primary full" onClick={save}>Save</button>
            {edit.kind === 'bin' && !edit.isNew && <button className="btn danger full" onClick={() => setArchive(edit.v.id)}>Archive bin</button>}
          </div>
        </Sheet>
      )}
      {archive && <Confirm title={`Archive ${archive}?`} danger body={`The bin stops being monitored and evaluated. Its readings, tasks and issue history are kept. ${s.tasks.some((t) => E.isActive(t) && t.binIds.includes(archive)) ? 'This bin has active tasks — archiving will be refused until they are resolved.' : ''}`} confirm="Archive" onConfirm={() => { if (act((st, u) => E.archiveBin(st, u, archive), 'Bin archived').ok) setEdit(null); }} onClose={() => setArchive(null)} />}
    </>
  );
}

// ======================= USERS =======================
const ROLE_LABEL: Record<Role, string> = { worker: 'Collection worker', contractor: 'Contractor / supervisor', official: 'Municipal official', admin: 'Administrator' };
const ACTION_LABEL: Record<E.Action, string> = {
  'task.assign': 'Assign / reassign tasks', 'task.cancel': 'Cancel requests', 'task.review': 'Review outcomes', 'task.delayNote': 'Record delay notes', 'task.followUp': 'Create follow-ups', 'task.manual': 'Create manual requests',
  'task.acknowledge': 'Acknowledge tasks', 'task.start': 'Start collection', 'task.record': 'Record bin outcomes & cleanliness', 'task.complete': 'Complete tasks', 'task.block': 'Mark tasks blocked',
  'issue.report': 'Report issues', 'issue.manage': 'Manage & resolve issues', 'oversight.note': 'Flag & add oversight notes', 'planning.record': 'Record planning recommendations',
  'admin.simulate': 'Simulate readings', 'admin.settings': 'Change operational settings', 'admin.users': 'Manage users', 'admin.infra': 'Manage infrastructure', 'admin.reset': 'Reset demo', 'admin.clock': 'Advance demo clock',
};
export function Users() {
  const s = useAppState();
  const act = useAction();
  const [edit, setEdit] = useState<{ u: User; isNew: boolean } | null>(null);
  const [err, setErr] = useState('');
  const [perm, setPerm] = useState<Role>('worker');
  const roles: Role[] = ['worker', 'contractor', 'official', 'admin'];
  return (
    <>
      <AppBar title="Users & roles" sub="Fictional demo accounts only" right={<BellButton />} />
      <div className="screen screen-pad stack-lg">
        <button className="btn primary full" onClick={() => setEdit({ isNew: true, u: { id: '', name: '', role: 'worker', areaIds: [s.areas[0].id], contractorId: s.contractors[0].id, team: '', active: true, available: true } })}><Plus size={17} />New demo user</button>
        {roles.map((r) => (
          <Section key={r} title={ROLE_LABEL[r]}>
            <div className="list">{s.users.filter((u) => u.role === r).map((u) => (
              <button key={u.id} className="li" onClick={() => { setErr(''); setEdit({ isNew: false, u: { ...u } }); }} style={{ opacity: u.active ? 1 : 0.55 }}>
                <div className="grow"><div style={{ fontWeight: 600 }}>{u.name}{!u.active && ' (inactive)'}</div><div className="xs muted mono">{u.id}</div><div className="xs muted">{u.areaIds.map((a) => E.getArea(s, a)?.name).join(', ')}{u.contractorId ? ` · ${E.getContractor(s, u.contractorId)?.name}` : ''}{u.team ? ` · ${u.team}` : ''}</div></div>
                <Pencil size={16} className="muted" />
              </button>
            ))}</div>
          </Section>
        ))}
        <Section title="Permission overview">
          <Seg value={perm} onChange={setPerm} options={roles.map((r) => ({ v: r, label: r === 'contractor' ? 'Contr.' : r === 'official' ? 'Official' : r[0].toUpperCase() + r.slice(1) }))} />
          <div className="card tight" style={{ marginTop: 8 }}>
            {E.PERMISSIONS[perm].map((a) => <div key={a} className="kv"><span>{ACTION_LABEL[a]}</span><span style={{ color: 'var(--low)' }}>Allowed</span></div>)}
            <div className="xs muted" style={{ marginTop: 6 }}>Visibility is also scoped: workers see only tasks assigned to them; contractors only their contractor areas; officials only their wards. Enforced in the shared engine on every action, not just by hiding menus.</div>
          </div>
        </Section>
      </div>
      {edit && (
        <Sheet title={edit.isNew ? 'New demo user' : 'Edit user'} onClose={() => setEdit(null)}>
          <div className="stack">
            <Field label="Name"><input className="input" value={edit.u.name} onChange={(e) => setEdit({ ...edit, u: { ...edit.u, name: e.target.value } })} /></Field>
            <Field label="User ID" hint="Must end in @pravah.demo"><input className="input" disabled={!edit.isNew} value={edit.u.id} onChange={(e) => setEdit({ ...edit, u: { ...edit.u, id: e.target.value.trim().toLowerCase() } })} /></Field>
            <Field label="Role"><select className="select" value={edit.u.role} onChange={(e) => setEdit({ ...edit, u: { ...edit.u, role: e.target.value as Role } })}>{roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
            <div><div className="label" style={{ marginBottom: 4 }}>Assigned areas</div>{s.areas.map((a) => (
              <label key={a.id} className="check"><input type="checkbox" checked={edit.u.areaIds.includes(a.id)} onChange={(e) => setEdit({ ...edit, u: { ...edit.u, areaIds: e.target.checked ? [...edit.u.areaIds, a.id] : edit.u.areaIds.filter((x) => x !== a.id) } })} />{a.name}</label>
            ))}</div>
            {(edit.u.role === 'worker' || edit.u.role === 'contractor') && (
              <Field label="Contractor"><select className="select" value={edit.u.contractorId ?? ''} onChange={(e) => setEdit({ ...edit, u: { ...edit.u, contractorId: e.target.value } })}>{s.contractors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            )}
            {edit.u.role === 'worker' && <Field label="Team"><input className="input" value={edit.u.team ?? ''} onChange={(e) => setEdit({ ...edit, u: { ...edit.u, team: e.target.value } })} /></Field>}
            <label className="check"><input type="checkbox" checked={edit.u.active} onChange={(e) => setEdit({ ...edit, u: { ...edit.u, active: e.target.checked } })} />Active (can sign in)</label>
            {err && <Banner tone="critical">{err}</Banner>}
            <button className="btn primary full" onClick={() => {
              const u = { ...edit.u, contractorId: edit.u.role === 'worker' || edit.u.role === 'contractor' ? edit.u.contractorId : undefined };
              const r = act((st, me) => E.upsertUser(st, me, u, edit.isNew), 'User saved');
              if (r.ok) setEdit(null); else setErr((r as { error: string }).error);
            }}>Save user</button>
            <div className="xs muted">Do not enter real municipal worker personal information.</div>
          </div>
        </Sheet>
      )}
    </>
  );
}

// ======================= SETTINGS =======================
export function AdminSettings() {
  const s = useAppState();
  const nav = useNav();
  const act = useAction();
  const [v, setV] = useState<Settings>(s.settings);
  const [reset, setReset] = useState(false);
  useEffect(() => setV(s.settings), [s.settings]);
  const errs = E.validateSettings(s, v);
  const changed = JSON.stringify(v) !== JSON.stringify(s.settings);
  const num = (k: keyof Settings, label: string, unit: string, step = 1) => (
    <Field label={label}>
      <div className="row"><input className="input num" type="number" step={step} value={String(v[k])} onChange={(e) => setV({ ...v, [k]: e.target.value === '' ? NaN : Number(e.target.value) })} /><span className="muted small" style={{ width: 40 }}>{unit}</span></div>
    </Field>
  );
  return (
    <>
      <AppBar title="Settings" sub="Operational configuration" right={<BellButton />} />
      <div className="screen screen-pad has-sticky stack-lg">
        <Banner tone="warn" icon={<Sliders size={17} />}><b>Prototype settings. Not official BMC service standards.</b> Changes apply immediately to the collection logic for all roles.</Banner>
        <Section title="Fill thresholds">
          <div className="stack">
            {num('highThreshold', 'Collection threshold (high fill)', '%')}
            {num('criticalThreshold', 'Critical fill threshold', '%')}
            <div className="xs muted">Bands: low 0–49%, medium 50%–{v.highThreshold - 1}%, collection {v.highThreshold}–{v.criticalThreshold - 1}%, critical {v.criticalThreshold}%+.</div>
          </div>
        </Section>
        <Section title="Cluster trigger">
          <div className="stack">
            <Seg value={v.triggerMode} onChange={(m) => setV({ ...v, triggerMode: m })} options={[{ v: 'count', label: 'Bin count' }, { v: 'proportion', label: 'Proportion' }]} />
            {v.triggerMode === 'count' ? num('triggerCount', 'Bins at threshold needed', 'bins') : (
              <Field label="Share of cluster bins at threshold"><div className="row"><input className="input num" type="number" min={1} max={100} value={Math.round(v.triggerProportion * 100)} onChange={(e) => setV({ ...v, triggerProportion: Number(e.target.value) / 100 })} /><span className="muted small" style={{ width: 40 }}>%</span></div></Field>
            )}
          </div>
        </Section>
        <Section title="Timing">
          <div className="stack">
            {num('waitLimitMin', 'Maximum waiting-time safeguard', 'min')}
            {num('freshnessMin', 'Reading-freshness limit', 'min')}
            {num('ackTargetMin', 'Acknowledgement target', 'min')}
            {num('completionTargetMin', 'Completion target (from request)', 'min')}
          </div>
        </Section>
        <Section title="Devices & records">
          <div className="stack">
            {num('lowBatteryPct', 'Low-battery warning threshold', '%')}
            <label className="check"><input type="checkbox" checked={v.heartbeat} onChange={(e) => setV({ ...v, heartbeat: e.target.checked })} />Simulated heartbeat: online devices re-confirm their last reading every {E.HEARTBEAT_MIN} min</label>
            <label className="check"><input type="checkbox" checked={v.requirePhoto} onChange={(e) => setV({ ...v, requirePhoto: e.target.checked })} />Require a photo when workers record the surrounding area</label>
          </div>
        </Section>
        {errs.length > 0 && <Banner tone="critical">{errs.map((e, i) => <div key={i}>{e}</div>)}</Banner>}
        <div className="list">
          <button className="li" onClick={() => nav.push({ kind: 'activitylog' })}><div className="iconbox s-brand"><Activity size={18} /></div><div className="grow"><div style={{ fontWeight: 600 }}>Activity log</div><div className="xs muted">{s.activity.length} audit events</div></div><ChevronRight size={18} className="muted" /></button>
          <button className="li" onClick={() => nav.push({ kind: 'profile' })}><div className="iconbox s-brand"><Pencil size={18} /></div><div className="grow"><div style={{ fontWeight: 600 }}>Profile, demo accounts & sign out</div><div className="xs muted">Switch role without losing data</div></div><ChevronRight size={18} className="muted" /></button>
          <button className="li" onClick={() => nav.push({ kind: 'issues' })}><div className="iconbox s-unknown"><Sliders size={18} /></div><div className="grow"><div style={{ fontWeight: 600 }}>Device & maintenance issues</div><div className="xs muted">{s.issues.filter((i) => i.status !== 'resolved').length} open</div></div><ChevronRight size={18} className="muted" /></button>
        </div>
        <Section title="Data & architecture">
          <div className="card small stack">
            <div><b>Storage:</b> {persistence.available ? 'Single-device demo state in browser local storage (survives refresh).' : 'In-memory only — browser storage unavailable; data is lost on refresh.'} No backend; separate devices do not share data.</div>
            <div><b>Future sensor payload</b> (prepared, not connected):</div>
            <pre className="mono" style={{ margin: 0, whiteSpace: 'pre-wrap', background: '#f3f5f1', padding: 10, borderRadius: 8, fontSize: 11.5 }}>{`{ "deviceId": "PRV-DEV-101", "binId": "KH-C01-B01",
  "timestamp": "…", "distanceCm": 22, "calibratedDepthCm": 120,
  "fillPercent": 82, "batteryPercent": 76,
  "connectionState": "online", "dataSource": "device" }`}</pre>
            <div className="muted">Current readings use dataSource "simulated" or "seed". The Arduino demonstrator is not connected to this app.</div>
          </div>
        </Section>
        <button className="btn danger full" onClick={() => setReset(true)}><RotateCcw size={17} />Reset demo data</button>
      </div>
      <div className="sticky-cta"><button className="btn primary full" disabled={!changed || errs.length > 0} onClick={() => act((st, u) => E.updateSettings(st, u, v), 'Settings saved — logic updated')}>{changed ? 'Save settings' : 'No unsaved changes'}</button></div>
      {reset && <ResetConfirm onClose={() => setReset(false)} />}
    </>
  );
}

export function ActivityLog() {
  const s = useAppState();
  const now = useNow();
  const [f, setF] = useState('all');
  const groups: Record<string, (t: string) => boolean> = {
    all: () => true,
    readings: (t) => /reading|Device|clock|discrepancy|Maintenance warning/i.test(t),
    requests: (t) => /request|demand|escalated|overdue|Acknowledgement delayed/i.test(t),
    tasks: (t) => /Task|Collection started|Bin outcome|assigned|reassigned|Block|Outcome reviewed|Delay/i.test(t),
    issues: (t) => /Issue|Maintenance|Flagged/i.test(t),
    config: (t) => /Settings|User|Bin |Cluster|Area|Contractor|Availability|seeded|Planning/i.test(t),
  };
  const list = [...s.activity].filter((e) => groups[f](e.type)).sort((a, b) => b.at - a.at);
  return (
    <>
      <AppBar back title="Activity log" sub="Audit trail of significant events" />
      <div className="screen screen-pad no-nav stack">
        <Chips value={f} onChange={setF} options={[{ v: 'all', label: 'All' }, { v: 'readings', label: 'Readings & devices' }, { v: 'requests', label: 'Requests' }, { v: 'tasks', label: 'Tasks' }, { v: 'issues', label: 'Issues' }, { v: 'config', label: 'Configuration' }]} />
        {list.length ? (
          <div className="list">{list.slice(0, 150).map((e) => (
            <div key={e.id} className="li" style={{ alignItems: 'flex-start' }}>
              <div className="grow">
                <div className="row between"><span style={{ fontWeight: 600, fontSize: 14 }}>{e.type}</span><span className="xs muted num">{fmtTime(e.at)}</span></div>
                <div className="small">{e.details}</div>
                <div className="xs muted">{E.userName(s, e.actorId)} · <span className="mono">{e.entity}</span> · {fmtAgo(e.at, now)}{e.seed ? ' · seeded' : ''}</div>
              </div>
            </div>
          ))}</div>
        ) : <Empty title="No events" />}
      </div>
    </>
  );
}

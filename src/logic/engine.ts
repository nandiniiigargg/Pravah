// Pravah collection engine: decision logic, task state machine, permissions and audit trail.
// All functions mutate a draft copy of State; the store clones state before calling them.
import type {
  ActivityEvent, Attachment, Bin, BinOutcome, BinStatus, Cleanliness, Cluster, Connection, Issue, IssueType,
  LogEntry, Notification, NotifAudience, NotifCategory, OutcomeReason, Priority, Recommendation, Role, Settings,
  SimResult, State, Task, TaskSource, User,
} from './types';

export const MIN = 60_000;
export const MEDIUM_FROM = 50;
export const HEARTBEAT_MIN = 10;

export const nowOf = (s: State) => Date.now() + s.clockOffsetMs;

// ---------- ids, audit, notifications ----------
const pad = (n: number, w = 3) => String(n).padStart(w, '0');
export function nextId(s: State, kind: keyof State['counters']): string {
  s.counters[kind] += 1;
  const n = s.counters[kind];
  switch (kind) {
    case 'req': return `PRV-REQ-${pad(n)}`;
    case 'iss': return `PRV-ISS-${pad(n)}`;
    case 'evt': return `EVT-${pad(n, 5)}`;
    case 'ntf': return `NTF-${pad(n, 5)}`;
    case 'rdg': return `RDG-${pad(n, 6)}`;
  }
}

export function log(s: State, type: string, actorId: string, entity: string, details: string, at = nowOf(s)): ActivityEvent {
  const e: ActivityEvent = { id: nextId(s, 'evt'), at, type, actorId, entity, details };
  s.activity.push(e);
  return e;
}

export function notify(
  s: State, category: NotifCategory, title: string, body: string,
  audience: NotifAudience, link?: Notification['link'],
) {
  s.notifications.push({ id: nextId(s, 'ntf'), at: nowOf(s), category, title, body, audience, link, readBy: [] });
}

const entry = (s: State, actorId: string, text: string): LogEntry => ({ at: nowOf(s), actorId, text });

// ---------- lookups ----------
export const getUser = (s: State, id: string) => s.users.find((u) => u.id === id);
export const getCluster = (s: State, id: string) => s.clusters.find((c) => c.id === id);
export const getBin = (s: State, id: string) => s.bins.find((b) => b.id === id);
export const getTask = (s: State, id: string) => s.tasks.find((t) => t.id === id);
export const getIssue = (s: State, id: string) => s.issues.find((i) => i.id === id);
export const getArea = (s: State, id: string) => s.areas.find((a) => a.id === id);
export const getContractor = (s: State, id: string) => s.contractors.find((c) => c.id === id);
export const clusterBins = (s: State, clusterId: string) =>
  s.bins.filter((b) => b.clusterId === clusterId && !b.archived);
export const userName = (s: State, id?: string) =>
  !id ? '—' : id === 'system' ? 'Pravah system' : getUser(s, id)?.name ?? id;

// ---------- bin and cluster status ----------
export function isReadingValid(s: State, b: Bin, t = nowOf(s)): boolean {
  if (b.connection === 'offline') return false;
  if (b.lastReadingAt == null) return false;
  return t - b.lastReadingAt <= s.settings.freshnessMin * MIN;
}

export function unknownReason(s: State, b: Bin, t = nowOf(s)): string | null {
  if (b.connection === 'offline') return 'Device offline';
  if (b.lastReadingAt == null) return 'No reading received';
  if (t - b.lastReadingAt > s.settings.freshnessMin * MIN) return 'Reading outdated';
  return null;
}

export function fillStatus(s: State, fill: number): Exclude<BinStatus, 'unknown'> {
  if (fill >= s.settings.criticalThreshold) return 'critical';
  if (fill >= s.settings.highThreshold) return 'high';
  if (fill >= MEDIUM_FROM) return 'medium';
  return 'low';
}

export function binStatus(s: State, b: Bin, t = nowOf(s)): BinStatus {
  if (!isReadingValid(s, b, t)) return 'unknown';
  return fillStatus(s, b.fill);
}

export function requiredCount(s: State, c: Cluster): number {
  const n = clusterBins(s, c.id).length;
  if (c.triggerCountOverride) return c.triggerCountOverride;
  if (s.settings.triggerMode === 'count') return s.settings.triggerCount;
  return Math.max(1, Math.ceil(s.settings.triggerProportion * n));
}

export interface ClusterEval {
  total: number;
  valid: number;
  unknown: number;
  offline: number;
  highIds: string[]; // valid bins >= high threshold (includes critical)
  criticalIds: string[];
  required: number;
  achievable: boolean;
  demand: boolean;
  coverage: 'full' | 'partial' | 'insufficient';
  summary: string;
}

export function evaluate(s: State, clusterId: string, t = nowOf(s)): ClusterEval {
  const c = getCluster(s, clusterId)!;
  const bins = clusterBins(s, clusterId);
  const valid = bins.filter((b) => isReadingValid(s, b, t));
  const highIds = valid.filter((b) => b.fill >= s.settings.highThreshold).map((b) => b.id);
  const criticalIds = valid.filter((b) => b.fill >= s.settings.criticalThreshold).map((b) => b.id);
  const required = requiredCount(s, c);
  const achievable = required <= bins.length;
  const demand = achievable && highIds.length >= required;
  const unknown = bins.length - valid.length;
  const coverage = unknown === 0 ? 'full' : valid.length < required ? 'insufficient' : 'partial';
  const hi = s.settings.highThreshold;
  let summary = demand
    ? `${highIds.length} of ${bins.length} monitored bins have reached ${hi}%. Collection demand identified.`
    : `${highIds.length} of ${bins.length} monitored bins have reached ${hi}%. Continue monitoring.`;
  if (!achievable) summary = `Trigger needs ${required} bins but this cluster has ${bins.length}. Review the cluster trigger setting.`;
  return { total: bins.length, valid: valid.length, unknown, offline: bins.filter((b) => b.connection === 'offline').length, highIds, criticalIds, required, achievable, demand, coverage, summary };
}

// ---------- task helpers ----------
export const TERMINAL = ['completed', 'partial', 'cancelled'] as const;
export const isTerminal = (t: Task) => (TERMINAL as readonly string[]).includes(t.state);
export const isActive = (t: Task) => !isTerminal(t);
export const taskBase = (t: Task) => t.scheduledFor ?? t.createdAt;

export function deadline(s: State, t: Task) { return taskBase(t) + s.settings.completionTargetMin * MIN; }
export function ackDeadline(s: State, t: Task) { return taskBase(t) + s.settings.ackTargetMin * MIN; }

export function isAckOverdue(s: State, t: Task, now = nowOf(s)) {
  return (t.state === 'new' || t.state === 'assigned') && now > ackDeadline(s, t);
}
export function isOverdue(s: State, t: Task, now = nowOf(s)) {
  return isActive(t) && now > deadline(s, t);
}
/** Whether a finished task finished after its completion target (for history metrics). */
export function wasLate(s: State, t: Task) {
  return t.completedAt != null && t.completedAt > deadline(s, t);
}
export function isUpcoming(s: State, t: Task, now = nowOf(s)) {
  return t.source === 'scheduled' && t.scheduledFor != null && t.scheduledFor > now && !t.startedAt && isActive(t);
}

/** Active task that already covers a bin. Scheduled routes count only once they have started. */
export function coveringTask(s: State, binId: string): Task | undefined {
  const cands = s.tasks.filter(
    (t) => isActive(t) && t.binIds.includes(binId) && !t.outcomes[binId] &&
      !(t.source === 'scheduled' && !t.startedAt),
  );
  const rank = (t: Task) => (t.source === 'demand' ? 0 : t.source === 'urgent' ? 1 : 2);
  return cands.sort((a, b) => rank(a) - rank(b))[0];
}

function createTask(
  s: State, p: { source: TaskSource; priority: Priority; clusterId: string; binIds: string[]; triggerBinIds: string[]; reason: string; actorId: string; followUpOf?: string },
): Task {
  const c = getCluster(s, p.clusterId)!;
  const t: Task = {
    id: nextId(s, 'req'), source: p.source, priority: p.priority, clusterId: p.clusterId, binIds: p.binIds,
    triggerBinIds: p.triggerBinIds, reason: p.reason, state: 'new', createdAt: nowOf(s), contractorId: c.contractorId,
    outcomes: {}, delayReasons: [], oversightNotes: [], followUpOf: p.followUpOf,
    history: [entry(s, p.actorId, `Request created — ${p.reason}`)],
  };
  s.tasks.push(t);
  log(s, 'Collection request generated', p.actorId, t.id, `${c.name}: ${p.reason}`);
  const urgent = p.priority === 'urgent';
  notify(s, urgent ? 'urgent' : 'request', urgent ? `Urgent collection: ${c.name}` : `New collection request: ${c.name}`,
    `${t.id} · ${p.reason}`, { contractorIds: [c.contractorId] }, { kind: 'task', id: t.id });
  return t;
}

// ---------- device issues ----------
function openIssue(s: State, type: IssueType, binId: string) {
  return s.issues.find((i) => i.type === type && i.binId === binId && i.status !== 'resolved');
}

function ensureDeviceIssue(s: State, type: IssueType, b: Bin, description: string): Issue | null {
  if (openIssue(s, type, b.id)) return null;
  const c = getCluster(s, b.clusterId)!;
  const iss: Issue = {
    id: nextId(s, 'iss'), type, clusterId: c.id, binId: b.id, contractorId: c.contractorId, description,
    reportedBy: 'system', createdAt: nowOf(s), status: 'open', actions: [entry(s, 'system', 'Automated device warning created')],
  };
  s.issues.push(iss);
  log(s, 'Maintenance warning', 'system', b.id, description);
  notify(s, 'maintenance', `Device warning: ${b.id}`, description, { contractorIds: [c.contractorId], roles: ['admin'] }, { kind: 'issue', id: iss.id });
  return iss;
}

function deviceChecks(s: State, b: Bin, lines?: string[]) {
  const t = nowOf(s);
  if (b.archived) return;
  if (b.connection === 'offline') {
    const i = ensureDeviceIssue(s, 'sensor_offline', b, `Monitoring device ${b.deviceId} is offline. Bin condition unknown — manual inspection required.`);
    if (i && lines) lines.push(`${b.id}: device offline — maintenance warning ${i.id}`);
  } else if (b.connection === 'silent' && b.lastReadingAt != null && t - b.lastReadingAt > s.settings.freshnessMin * MIN) {
    const i = ensureDeviceIssue(s, 'stale_reading', b, `No new reading from ${b.deviceId} for over ${s.settings.freshnessMin} min. Status unknown — manual inspection required.`);
    if (i && lines) lines.push(`${b.id}: reading outdated — maintenance warning ${i.id}`);
  }
  if (b.battery != null && b.battery < s.settings.lowBatteryPct) {
    const i = ensureDeviceIssue(s, 'low_battery', b, `Battery at ${b.battery}% on ${b.deviceId} (below ${s.settings.lowBatteryPct}%).`);
    if (i && lines) lines.push(`${b.id}: low battery — maintenance warning ${i.id}`);
  }
}

// ---------- core collection decision logic ----------
export function evaluateCluster(s: State, clusterId: string, actorId: string, lines: string[], taskIds: string[]) {
  const c = getCluster(s, clusterId)!;
  const ev = evaluate(s, clusterId);
  const hi = s.settings.highThreshold;
  lines.push(`${ev.highIds.length} of ${ev.total} monitored bins at collection threshold (${hi}%+)`);
  if (ev.coverage !== 'full') lines.push(`Monitoring coverage incomplete: ${ev.unknown} of ${ev.total} bins unknown`);

  const existingDemand = s.tasks.find((t) => isActive(t) && t.clusterId === clusterId && t.source === 'demand');
  if (ev.demand) {
    if (existingDemand) {
      const before = existingDemand.triggerBinIds.join(',');
      existingDemand.triggerBinIds = Array.from(new Set([...existingDemand.triggerBinIds, ...ev.highIds]));
      if (existingDemand.triggerBinIds.join(',') !== before) {
        existingDemand.history.push(entry(s, actorId, `Reading update: ${ev.highIds.length} of ${ev.total} bins now at threshold`));
      }
      lines.push(`Existing request ${existingDemand.id} updated — no duplicate created`);
      taskIds.push(existingDemand.id);
    } else {
      log(s, 'Collection demand identified', actorId, clusterId, ev.summary);
      const t = createTask(s, {
        source: 'demand', priority: 'high', clusterId, binIds: clusterBins(s, clusterId).map((b) => b.id),
        triggerBinIds: ev.highIds, actorId,
        reason: `${ev.highIds.length} of ${ev.total} monitored bins reached ${hi}% or more (trigger: ${ev.required})`,
      });
      lines.push(`Collection request generated: ${t.id}`);
      taskIds.push(t.id);
    }
  } else if (ev.achievable) {
    lines.push(ev.highIds.length >= ev.required ? 'Collection demand identified' : 'No cluster collection needed — continue monitoring');
  } else {
    lines.push(ev.summary);
  }

  // Critical-bin exception: never wait for the rest of the cluster.
  for (const binId of ev.criticalIds) {
    const b = getBin(s, binId)!;
    const cover = coveringTask(s, binId);
    if (cover) {
      if (cover.priority !== 'urgent') {
        cover.priority = 'urgent';
        if (!cover.triggerBinIds.includes(binId)) cover.triggerBinIds.push(binId);
        const why = `Escalated to urgent: ${binId} reached critical fill level (${b.fill}%)`;
        cover.history.push(entry(s, actorId, why));
        log(s, 'Request escalated', actorId, cover.id, why);
        notify(s, 'urgent', `Request escalated: ${c.name}`, `${cover.id} · ${why}`, { contractorIds: [c.contractorId], userIds: cover.workerId ? [cover.workerId] : [] }, { kind: 'task', id: cover.id });
        lines.push(`${binId} critical (${b.fill}%) — existing request ${cover.id} escalated to urgent (no duplicate)`);
      } else {
        lines.push(`${binId} critical (${b.fill}%) — already covered by urgent request ${cover.id}`);
      }
      if (!taskIds.includes(cover.id)) taskIds.push(cover.id);
    } else {
      const t = createTask(s, {
        source: 'urgent', priority: 'urgent', clusterId, binIds: [binId], triggerBinIds: [binId], actorId,
        reason: `${binId} reached critical fill level (${b.fill}%) — collect without waiting for the rest of the cluster`,
      });
      lines.push(`${binId} critical (${b.fill}%) — urgent individual-bin request ${t.id} generated`);
      taskIds.push(t.id);
    }
  }
}

export interface ReadingUpdate { binId: string; fill?: number; connection?: Connection; battery?: number | null }

/** Applies simulated readings for one cluster, then evaluates collection demand. */
export function applyReadings(s: State, actorId: string, clusterId: string, updates: ReadingUpdate[]): SimResult {
  const t = nowOf(s);
  const c = getCluster(s, clusterId)!;
  const lines: string[] = [];
  const taskIds: string[] = [];
  for (const u of updates) {
    const b = getBin(s, u.binId);
    if (!b || b.clusterId !== clusterId || b.archived) continue;
    if (u.connection && u.connection !== b.connection) {
      log(s, 'Device status changed', actorId, b.deviceId, `${b.id}: ${b.connection} → ${u.connection} (simulated)`);
      b.connection = u.connection;
      if (u.connection === 'online') lines.push(`${b.id}: device back online`);
    }
    if (u.battery !== undefined) b.battery = u.battery;
    if (b.connection !== 'online' || u.fill == null) continue; // an offline or silent device cannot deliver a reading
    const fill = Math.max(0, Math.min(100, Math.round(u.fill)));
    b.fill = fill;
    b.lastReadingAt = t;
    b.highSince = fill >= s.settings.highThreshold ? b.highSince ?? t : null;
    s.readings.push({
      id: nextId(s, 'rdg'), deviceId: b.deviceId, binId: b.id, timestamp: t, distanceCm: Math.round(120 * (1 - fill / 100)),
      calibratedDepthCm: 120, fillPercent: fill, batteryPercent: b.battery, connectionState: b.connection, dataSource: 'simulated',
    });
    if (b.awaitingReadingSince != null) {
      if (fill >= s.settings.highThreshold) {
        const iss: Issue = {
          id: nextId(s, 'iss'), type: 'discrepancy', clusterId, binId: b.id, contractorId: c.contractorId, reportedBy: 'system',
          createdAt: t, status: 'open', description: `Collection was reported, but the next reading is still ${fill}%. Inspect the bin and the monitoring device.`,
          actions: [entry(s, 'system', 'Post-collection discrepancy detected; collection record kept unchanged')],
        };
        s.issues.push(iss);
        log(s, 'Post-collection discrepancy', 'system', b.id, iss.description);
        notify(s, 'maintenance', `Inspection needed: ${b.id}`, iss.description, { contractorIds: [c.contractorId] }, { kind: 'issue', id: iss.id });
        lines.push(`${b.id}: still ${fill}% after reported collection — inspection issue ${iss.id}`);
      } else {
        lines.push(`${b.id}: post-collection reading ${fill}% confirms reduced fill`);
      }
      b.awaitingReadingSince = null;
    }
  }
  log(s, 'Simulated reading updated', actorId, clusterId, updates.filter((u) => u.fill != null).map((u) => `${u.binId.slice(-3)}=${u.fill}%`).join(', ') || 'device states changed');
  evaluateCluster(s, clusterId, actorId, lines, taskIds);
  for (const b of clusterBins(s, clusterId)) deviceChecks(s, b, lines);
  const res: SimResult = { at: t, clusterId, lines, taskIds };
  s.lastSim = res;
  return res;
}

/** Periodic checks: heartbeat, waiting-time safeguard, overdue timing, device warnings. Returns true if state changed. */
export function tick(s: State): boolean {
  const t = nowOf(s);
  const before = s.counters.evt + s.counters.ntf + s.counters.iss + s.counters.req;
  let changed = false;
  for (const b of s.bins) {
    if (b.archived) continue;
    if (s.settings.heartbeat && b.connection === 'online' && b.lastReadingAt != null && t - b.lastReadingAt > HEARTBEAT_MIN * MIN) {
      b.lastReadingAt = t; // simulated heartbeat: device re-confirms the same estimated fill
      changed = true;
    }
    deviceChecks(s, b);
    // Maximum waiting-time safeguard.
    if (b.highSince != null && b.awaitingReadingSince == null && isReadingValid(s, b, t) && b.fill >= s.settings.highThreshold &&
      t - b.highSince > s.settings.waitLimitMin * MIN && !coveringTask(s, b.id)) {
      const tk = createTask(s, {
        source: 'timed', priority: 'high', clusterId: b.clusterId, binIds: [b.id], triggerBinIds: [b.id], actorId: 'system',
        reason: `${b.id} has stayed at or above ${s.settings.highThreshold}% for more than ${s.settings.waitLimitMin} min (waiting-time safeguard)`,
      });
      void tk;
    }
  }
  for (const tk of s.tasks) {
    if (!isActive(tk)) continue;
    const c = getCluster(s, tk.clusterId);
    if (!c) continue;
    if (isAckOverdue(s, tk, t) && !tk.ackOverdueLogged) {
      tk.ackOverdueLogged = true;
      tk.history.push({ at: t, actorId: 'system', text: `Acknowledgement target (${s.settings.ackTargetMin} min) exceeded` });
      log(s, 'Acknowledgement delayed', 'system', tk.id, `${c.name}: not acknowledged within ${s.settings.ackTargetMin} min`);
      notify(s, 'delayed_ack', `Acknowledgement delayed: ${c.name}`, `${tk.id} has not been acknowledged within ${s.settings.ackTargetMin} min.`, { contractorIds: [tk.contractorId] }, { kind: 'task', id: tk.id });
    }
    if (isOverdue(s, tk, t) && !tk.completionOverdueLogged) {
      tk.completionOverdueLogged = true;
      tk.history.push({ at: t, actorId: 'system', text: `Response overdue: completion target (${s.settings.completionTargetMin} min) exceeded` });
      log(s, 'Request overdue', 'system', tk.id, `${c.name}: response overdue`);
      notify(s, 'overdue', `Response overdue: ${c.name}`, `${tk.id} passed its ${s.settings.completionTargetMin}-min completion target. Still open.`, { contractorIds: [tk.contractorId], roles: ['official'], areaIds: [c.areaId] }, { kind: 'task', id: tk.id });
    }
  }
  const after = s.counters.evt + s.counters.ntf + s.counters.iss + s.counters.req;
  return changed || after !== before;
}

// ---------- permissions ----------
export type Action =
  | 'task.assign' | 'task.cancel' | 'task.review' | 'task.delayNote' | 'task.followUp' | 'task.manual'
  | 'task.acknowledge' | 'task.start' | 'task.record' | 'task.complete' | 'task.block'
  | 'issue.report' | 'issue.manage' | 'oversight.note' | 'planning.record'
  | 'admin.simulate' | 'admin.settings' | 'admin.users' | 'admin.infra' | 'admin.reset' | 'admin.clock';

export const PERMISSIONS: Record<Role, Action[]> = {
  worker: ['task.acknowledge', 'task.start', 'task.record', 'task.complete', 'task.block', 'issue.report'],
  contractor: ['task.assign', 'task.cancel', 'task.review', 'task.delayNote', 'task.followUp', 'task.manual', 'issue.report', 'issue.manage'],
  official: ['oversight.note', 'planning.record'],
  admin: ['admin.simulate', 'admin.settings', 'admin.users', 'admin.infra', 'admin.reset', 'admin.clock', 'issue.manage'],
};
export const can = (u: User | undefined, a: Action) => !!u && u.active && PERMISSIONS[u.role].includes(a);

// ---------- scoping (what each user may see) ----------
export function visibleClusters(s: State, u: User): Cluster[] {
  const live = s.clusters.filter((c) => !c.archived);
  if (u.role === 'admin') return live;
  if (u.role === 'official') return live.filter((c) => u.areaIds.includes(c.areaId));
  return live.filter((c) => c.contractorId === u.contractorId && u.areaIds.includes(c.areaId));
}
export function visibleTasks(s: State, u: User): Task[] {
  if (u.role === 'admin') return s.tasks;
  if (u.role === 'worker') return s.tasks.filter((t) => t.workerId === u.id);
  if (u.role === 'contractor') return s.tasks.filter((t) => t.contractorId === u.contractorId);
  const ids = new Set(visibleClusters(s, u).map((c) => c.id));
  return s.tasks.filter((t) => ids.has(t.clusterId));
}
export function visibleIssues(s: State, u: User): Issue[] {
  if (u.role === 'admin') return s.issues;
  if (u.role === 'worker') return s.issues.filter((i) => i.reportedBy === u.id);
  if (u.role === 'contractor') return s.issues.filter((i) => i.contractorId === u.contractorId);
  const ids = new Set(visibleClusters(s, u).map((c) => c.id));
  return s.issues.filter((i) => ids.has(i.clusterId));
}
export function visibleNotifications(s: State, u: User): Notification[] {
  return s.notifications.filter((n) => {
    const a = n.audience;
    if (a.userIds?.includes(u.id)) return true;
    if (u.role === 'contractor' && u.contractorId && a.contractorIds?.includes(u.contractorId)) return true;
    if (a.roles?.includes(u.role)) {
      if (u.role === 'official' && a.areaIds) return a.areaIds.some((x) => u.areaIds.includes(x));
      return true;
    }
    return false;
  });
}
export function canSeeCluster(s: State, u: User, clusterId: string) {
  return visibleClusters(s, u).some((c) => c.id === clusterId);
}

// ---------- task lifecycle ----------
type R = string | null; // error message or null on success

function taskFor(s: State, u: User, id: string, action: Action): Task | string {
  if (!can(u, action)) return 'Your role does not have permission for this action.';
  const t = getTask(s, id);
  if (!t) return 'Task not found.';
  if (u.role === 'worker' && t.workerId !== u.id) return 'This task is not assigned to you.';
  if (u.role === 'contractor' && t.contractorId !== u.contractorId) return 'This request belongs to another contractor area.';
  return t;
}

export function eligibleWorkers(s: State, t: Task): User[] {
  const c = getCluster(s, t.clusterId)!;
  return s.users.filter((u) => u.role === 'worker' && u.active && u.contractorId === t.contractorId && u.areaIds.includes(c.areaId));
}

export function assignTask(s: State, u: User, taskId: string, workerId: string): R {
  const t = taskFor(s, u, taskId, 'task.assign');
  if (typeof t === 'string') return t;
  if (!['new', 'assigned', 'acknowledged', 'blocked'].includes(t.state)) return 'Only new, assigned, acknowledged or blocked tasks can be (re)assigned.';
  const w = eligibleWorkers(s, t).find((x) => x.id === workerId);
  if (!w) return 'This worker is not eligible for this area or contractor.';
  if (w.available === false) return `${w.name} is marked unavailable.`;
  if (t.workerId === workerId && t.state !== 'blocked') return 'Task is already assigned to this worker.';
  const prev = t.workerId;
  const at = nowOf(s);
  t.workerId = workerId;
  t.state = 'assigned';
  t.assignedAt = at;
  t.acknowledgedAt = undefined;
  t.startedAt = t.startedAt && prev === workerId ? t.startedAt : undefined;
  t.blockedReason = undefined;
  const text = prev && prev !== workerId ? `Reassigned from ${userName(s, prev)} to ${w.name}` : `Assigned to ${w.name}`;
  t.history.push(entry(s, u.id, text));
  log(s, prev ? 'Request reassigned' : 'Request assigned', u.id, t.id, text);
  const c = getCluster(s, t.clusterId)!;
  notify(s, 'assignment', `New task: ${c.name}`, `${t.id} · ${t.binIds.length} bin${t.binIds.length > 1 ? 's' : ''} · ${t.priority === 'urgent' ? 'Urgent' : t.priority === 'high' ? 'High priority' : 'Normal'}`, { userIds: [workerId] }, { kind: 'task', id: t.id });
  if (prev && prev !== workerId) notify(s, 'service', `Task reassigned: ${c.name}`, `${t.id} was reassigned to another team member.`, { userIds: [prev] }, { kind: 'task', id: t.id });
  return null;
}

export function acknowledgeTask(s: State, u: User, id: string): R {
  const t = taskFor(s, u, id, 'task.acknowledge');
  if (typeof t === 'string') return t;
  if (t.state !== 'assigned') return 'Only an assigned task can be acknowledged.';
  t.state = 'acknowledged';
  t.acknowledgedAt = nowOf(s);
  t.history.push(entry(s, u.id, 'Task acknowledged'));
  log(s, 'Task acknowledged', u.id, t.id, `${getCluster(s, t.clusterId)?.name}`);
  return null;
}

export function startTask(s: State, u: User, id: string): R {
  const t = taskFor(s, u, id, 'task.start');
  if (typeof t === 'string') return t;
  if (t.state !== 'acknowledged') return 'Acknowledge the task before starting collection.';
  t.state = 'in_progress';
  t.startedAt = nowOf(s);
  t.history.push(entry(s, u.id, 'Collection started'));
  log(s, 'Collection started', u.id, t.id, `${getCluster(s, t.clusterId)?.name}`);
  return null;
}

export function recordOutcome(s: State, u: User, id: string, binId: string, outcome: BinOutcome, reason?: OutcomeReason, note?: string): R {
  const t = taskFor(s, u, id, 'task.record');
  if (typeof t === 'string') return t;
  if (t.state !== 'in_progress') return 'Start collection before recording outcomes.';
  if (!t.binIds.includes(binId)) return 'This bin is not part of the task.';
  if ((outcome === 'partial' || outcome === 'unable') && !reason) return 'Choose a reason for this exception.';
  if (reason === 'other' && !note?.trim()) return 'Add a short note for “Other”.';
  t.outcomes[binId] = { outcome, reason: outcome === 'collected' ? undefined : reason, note: note?.trim() || undefined, at: nowOf(s) };
  log(s, 'Bin outcome recorded', u.id, t.id, `${binId}: ${outcome}${reason ? ` (${reason})` : ''}`);
  return null;
}

export function clearOutcome(s: State, u: User, id: string, binId: string): R {
  const t = taskFor(s, u, id, 'task.record');
  if (typeof t === 'string') return t;
  if (t.state !== 'in_progress') return 'Task is not in progress.';
  delete t.outcomes[binId];
  return null;
}

export function setCleanliness(s: State, u: User, id: string, status: Cleanliness, note?: string, attachment?: Attachment): R {
  const t = taskFor(s, u, id, 'task.record');
  if (typeof t === 'string') return t;
  if (t.state !== 'in_progress') return 'Task is not in progress.';
  t.cleanliness = { status, note: note?.trim() || undefined, attachment, at: nowOf(s) };
  return null;
}

export function missingOutcomes(t: Task) { return t.binIds.filter((b) => !t.outcomes[b]); }

export function completeTask(s: State, u: User, id: string, note?: string): R {
  const t = taskFor(s, u, id, 'task.complete');
  if (typeof t === 'string') return t;
  if (t.state !== 'in_progress') return 'Task is not in progress.';
  const missing = missingOutcomes(t);
  if (missing.length) return `Record an outcome for every bin first (${missing.length} missing).`;
  if (!t.cleanliness) return 'Record the surrounding area condition first.';
  if (s.settings.requirePhoto && !t.cleanliness.attachment) return 'A photo is required by the current configuration.';
  const at = nowOf(s);
  const c = getCluster(s, t.clusterId)!;
  const unresolved = t.binIds.filter((b) => !['collected', 'not_required'].includes(t.outcomes[b].outcome));
  t.state = unresolved.length ? 'partial' : 'completed';
  t.completedAt = at;
  t.completionNote = note?.trim() || undefined;
  for (const bid of t.binIds) {
    const o = t.outcomes[bid].outcome;
    const b = getBin(s, bid);
    if (!b) continue;
    if (o === 'collected' || o === 'partial') {
      b.lastCollectedAt = at;
      b.awaitingReadingSince = at;
      b.highSince = null;
    }
  }
  const sum = `${t.binIds.length - unresolved.length} of ${t.binIds.length} bins resolved; surroundings: ${t.cleanliness.status}`;
  t.history.push(entry(s, u.id, t.state === 'completed' ? `Collection completed — ${sum}` : `Partially completed — ${sum}`));
  log(s, t.state === 'completed' ? 'Task completed' : 'Task partially completed', u.id, t.id, `${c.name}: ${sum}`);
  notify(s, t.state === 'completed' ? 'service' : 'incomplete', t.state === 'completed' ? `Collection recorded: ${c.name}` : `Collection incomplete: ${c.name}`,
    `${t.id} · ${sum}`, { contractorIds: [t.contractorId], ...(t.state === 'partial' ? { roles: ['official' as Role], areaIds: [c.areaId] } : {}) }, { kind: 'task', id: t.id });
  if (unresolved.length) {
    const iss = rawIssue(s, 'collection_incomplete', c, `${t.id}: ${unresolved.join(', ')} not fully collected (${unresolved.map((b) => t.outcomes[b].reason ?? t.outcomes[b].outcome).join(', ')}).`, u.id, undefined, t.id);
    iss.binId = unresolved.length === 1 ? unresolved[0] : undefined;
  }
  if (t.cleanliness.status === 'scattered' || t.cleanliness.status === 'needs_cleaning') {
    rawIssue(s, 'cleanliness_unresolved', c, `${t.id}: surrounding area ${t.cleanliness.status === 'scattered' ? 'has scattered waste' : 'needs additional cleaning'}.${t.cleanliness.note ? ` Note: ${t.cleanliness.note}` : ''}`, u.id, t.cleanliness.attachment, t.id);
  }
  return null;
}

export function blockTask(s: State, u: User, id: string, reason: string): R {
  const t = taskFor(s, u, id, 'task.block');
  if (typeof t === 'string') return t;
  if (!['acknowledged', 'in_progress'].includes(t.state)) return 'Only an acknowledged or in-progress task can be marked blocked.';
  if (!reason.trim()) return 'Describe what is blocking the task.';
  t.state = 'blocked';
  t.blockedReason = reason.trim();
  t.history.push(entry(s, u.id, `Blocked — ${reason.trim()}`));
  log(s, 'Task blocked', u.id, t.id, reason.trim());
  const c = getCluster(s, t.clusterId)!;
  notify(s, 'incomplete', `Task blocked: ${c.name}`, `${t.id} · ${reason.trim()}`, { contractorIds: [t.contractorId] }, { kind: 'task', id: t.id });
  return null;
}

export function returnBlocked(s: State, u: User, id: string, note: string): R {
  const t = taskFor(s, u, id, 'task.assign');
  if (typeof t === 'string') return t;
  if (t.state !== 'blocked') return 'Task is not blocked.';
  if (!note.trim()) return 'Add a note on how the block was resolved.';
  t.state = t.startedAt ? 'in_progress' : 'acknowledged';
  t.blockedReason = undefined;
  t.history.push(entry(s, u.id, `Block resolved by supervisor — ${note.trim()}`));
  log(s, 'Block resolved', u.id, t.id, note.trim());
  if (t.workerId) notify(s, 'service', 'Task can continue', `${t.id} · ${note.trim()}`, { userIds: [t.workerId] }, { kind: 'task', id: t.id });
  return null;
}

export function cancelTask(s: State, u: User, id: string, reason: string): R {
  const t = taskFor(s, u, id, 'task.cancel');
  if (typeof t === 'string') return t;
  if (isTerminal(t)) return 'A finished task cannot be cancelled.';
  if (!reason.trim()) return 'A cancellation reason is required.';
  t.state = 'cancelled';
  t.cancelledAt = nowOf(s);
  t.history.push(entry(s, u.id, `Cancelled by supervisor — ${reason.trim()}`));
  log(s, 'Request cancelled', u.id, t.id, reason.trim());
  return null;
}

export function addDelayReason(s: State, u: User, id: string, text: string): R {
  const t = taskFor(s, u, id, 'task.delayNote');
  if (typeof t === 'string') return t;
  if (!text.trim()) return 'Note cannot be empty.';
  t.delayReasons.push(entry(s, u.id, text.trim()));
  t.history.push(entry(s, u.id, `Coordination note: ${text.trim()}`));
  log(s, 'Delay reason recorded', u.id, t.id, text.trim());
  return null;
}

export function reviewTask(s: State, u: User, id: string): R {
  const t = taskFor(s, u, id, 'task.review');
  if (typeof t === 'string') return t;
  if (t.state !== 'completed') return 'Only completed tasks can be closed as reviewed.';
  t.reviewedAt = nowOf(s);
  t.history.push(entry(s, u.id, 'Outcome reviewed by contractor — no further follow-up needed'));
  log(s, 'Outcome reviewed', u.id, t.id, 'No follow-up needed');
  return null;
}

export function createFollowUp(s: State, u: User, id: string): string | { id: string } {
  const t = taskFor(s, u, id, 'task.followUp');
  if (typeof t === 'string') return t;
  if (!isTerminal(t) || t.state === 'cancelled') return 'Follow-up is only possible for finished tasks.';
  if (t.followUpId) return `Follow-up ${t.followUpId} already exists.`;
  const outstanding = t.binIds.filter((b) => t.outcomes[b] && !['collected', 'not_required'].includes(t.outcomes[b].outcome));
  const binIds = outstanding.length ? outstanding : t.binIds;
  const n = createTask(s, {
    source: 'manual', priority: 'high', clusterId: t.clusterId, binIds, triggerBinIds: binIds, actorId: u.id, followUpOf: t.id,
    reason: `Follow-up to ${t.id}: ${outstanding.length ? `${outstanding.length} bin(s) not fully collected` : 'supervisor requested re-check'}`,
  });
  t.followUpId = n.id;
  t.history.push(entry(s, u.id, `Follow-up request ${n.id} created (original record kept)`));
  return { id: n.id };
}

export function createManualRequest(s: State, u: User, clusterId: string, binIds: string[], note: string, urgent: boolean): string | { id: string } {
  if (!can(u, 'task.manual')) return 'Your role cannot create collection requests.';
  const c = getCluster(s, clusterId);
  if (!c || c.contractorId !== u.contractorId) return 'This cluster is outside your assigned area.';
  if (!binIds.length) return 'Select at least one bin.';
  if (!note.trim()) return 'Describe why this collection is needed.';
  const covered = binIds.filter((b) => coveringTask(s, b));
  if (covered.length === binIds.length) return `An active request already covers ${binIds.length > 1 ? 'these bins' : 'this bin'} (${coveringTask(s, covered[0])!.id}).`;
  const fresh = binIds.filter((b) => !coveringTask(s, b));
  const t = createTask(s, { source: 'manual', priority: urgent ? 'urgent' : 'normal', clusterId, binIds: fresh, triggerBinIds: fresh, actorId: u.id, reason: `Manual request: ${note.trim()}` });
  return { id: t.id };
}

// ---------- issues ----------
function rawIssue(s: State, type: IssueType, c: Cluster, description: string, by: string, evidence?: Attachment, taskId?: string, binId?: string): Issue {
  const iss: Issue = {
    id: nextId(s, 'iss'), type, clusterId: c.id, binId, taskId, contractorId: c.contractorId, description, reportedBy: by,
    createdAt: nowOf(s), status: 'open', evidence, actions: [entry(s, by, 'Issue reported')],
  };
  s.issues.push(iss);
  log(s, 'Issue reported', by, iss.id, `${ISSUE_LABEL[type]} · ${c.name}${binId ? ` · ${binId}` : ''}`);
  notify(s, 'maintenance', `${ISSUE_LABEL[type]}: ${c.name}`, description, { contractorIds: [c.contractorId] }, { kind: 'issue', id: iss.id });
  return iss;
}

export const ISSUE_LABEL: Record<IssueType, string> = {
  sensor_offline: 'Sensor offline', stale_reading: 'Reading outdated', low_battery: 'Low battery', calibration: 'Calibration required',
  inaccurate: 'Suspected inaccurate reading', bin_damage: 'Bin damage', access: 'Access obstruction', sensor_problem: 'Sensor problem',
  surrounding_waste: 'Surrounding waste', vehicle: 'Vehicle or collection constraint', collection_incomplete: 'Collection incomplete',
  cleanliness_unresolved: 'Surrounding cleanliness unresolved', discrepancy: 'Post-collection reading discrepancy',
  cleaning_required: 'Cleaning required', replacement_required: 'Replacement required', overflow_reported: 'Reported overflow', other: 'Other',
};
export const DEVICE_ISSUES: IssueType[] = ['sensor_offline', 'stale_reading', 'low_battery', 'calibration', 'inaccurate', 'sensor_problem', 'replacement_required', 'discrepancy'];

export function reportIssue(s: State, u: User, p: { clusterId: string; binId?: string; type: IssueType; description: string; evidence?: Attachment }): string | { id: string } {
  if (!can(u, 'issue.report') && !can(u, 'issue.manage')) return 'Your role cannot report issues.';
  if (!canSeeCluster(s, u, p.clusterId)) return 'You can only report issues for your assigned locations.';
  const c = getCluster(s, p.clusterId)!;
  if (p.binId && getBin(s, p.binId)?.clusterId !== c.id) return 'Selected bin is not in this cluster.';
  if (p.type === 'other' && !p.description.trim()) return 'Describe the issue.';
  const iss = rawIssue(s, p.type, c, p.description.trim() || ISSUE_LABEL[p.type], u.id, p.evidence, undefined, p.binId);
  return { id: iss.id };
}

function issueFor(s: State, u: User, id: string): Issue | string {
  if (!can(u, 'issue.manage')) return 'Your role cannot manage issues.';
  const i = getIssue(s, id);
  if (!i) return 'Issue not found.';
  if (u.role === 'contractor' && i.contractorId !== u.contractorId) return 'Issue belongs to another contractor area.';
  return i;
}

export function issueAction(s: State, u: User, id: string, kind: 'review' | 'assign' | 'action' | 'resolve' | 'escalate', text: string): R {
  const i = issueFor(s, u, id);
  if (typeof i === 'string') return i;
  if (i.status === 'resolved') return 'Issue is already resolved.';
  const tx = text.trim();
  if (kind !== 'review' && !tx) return kind === 'resolve' ? 'Describe how the fix was verified.' : 'Add details.';
  const at = nowOf(s);
  if (kind === 'review') { i.status = 'in_review'; i.actions.push({ at, actorId: u.id, text: 'Under review' }); }
  if (kind === 'assign') { i.status = 'assigned'; i.maintenanceAssignee = tx; i.actions.push({ at, actorId: u.id, text: `Maintenance assigned to ${tx}` }); }
  if (kind === 'action') i.actions.push({ at, actorId: u.id, text: `Action: ${tx}` });
  if (kind === 'escalate') {
    i.status = 'escalated';
    i.actions.push({ at, actorId: u.id, text: `Escalated: ${tx}` });
    const c = getCluster(s, i.clusterId)!;
    notify(s, 'maintenance', `Issue escalated: ${c.name}`, `${i.id} · ${ISSUE_LABEL[i.type]} · ${tx}`, { roles: ['official'], areaIds: [c.areaId] }, { kind: 'issue', id: i.id });
  }
  if (kind === 'resolve') {
    i.status = 'resolved';
    i.resolvedAt = at;
    i.actions.push({ at, actorId: u.id, text: `Resolved after verification: ${tx}` });
    const b = i.binId ? getBin(s, i.binId) : undefined;
    if (b && DEVICE_ISSUES.includes(i.type)) {
      b.lastServiceAt = at;
      if (i.type === 'sensor_offline' || i.type === 'stale_reading') b.connection = 'online'; // awaits a fresh reading; status stays unknown until then
      if (i.type === 'low_battery' || i.type === 'replacement_required') b.battery = 100;
      if (i.type === 'calibration' || i.type === 'inaccurate' || i.type === 'discrepancy') b.calibration = 'ok';
      i.actions.push({ at, actorId: 'system', text: `Device record updated (${b.deviceId}). Status remains unknown until a new reading arrives.` });
    }
  }
  log(s, kind === 'resolve' ? 'Maintenance resolved' : `Issue ${kind}`, u.id, i.id, tx || 'Under review');
  return null;
}

export function flagItem(s: State, u: User, kind: 'task' | 'issue', id: string, note: string): R {
  if (!can(u, 'oversight.note')) return 'Only municipal officials can add oversight notes.';
  if (!note.trim()) return 'Add an oversight note.';
  const at = nowOf(s);
  if (kind === 'task') {
    const t = getTask(s, id);
    if (!t || !canSeeCluster(s, u, t.clusterId)) return 'Task not in your wards.';
    t.flagged = true;
    t.oversightNotes.push({ at, actorId: u.id, text: note.trim() });
    t.history.push({ at, actorId: u.id, text: `Flagged for follow-up by municipal oversight: ${note.trim()}` });
    notify(s, 'service', `Flagged by municipal oversight`, `${t.id} · ${note.trim()}`, { contractorIds: [t.contractorId] }, { kind: 'task', id });
  } else {
    const i = getIssue(s, id);
    if (!i || !canSeeCluster(s, u, i.clusterId)) return 'Issue not in your wards.';
    i.flagged = true;
    i.actions.push({ at, actorId: u.id, text: `Flagged for follow-up by municipal oversight: ${note.trim()}` });
    notify(s, 'maintenance', `Flagged by municipal oversight`, `${i.id} · ${note.trim()}`, { contractorIds: [i.contractorId] }, { kind: 'issue', id });
  }
  log(s, 'Flagged for follow-up', u.id, id, note.trim());
  return null;
}

export function addRecommendation(s: State, u: User, r: Omit<Recommendation, 'id' | 'at' | 'by'>): R {
  if (!can(u, 'planning.record')) return 'Only municipal officials can record planning recommendations.';
  if (!r.text.trim()) return 'Write the recommendation.';
  if (!u.areaIds.includes(r.areaId)) return 'Area not in your wards.';
  s.recommendations.push({ ...r, text: r.text.trim(), id: `REC-${pad(s.recommendations.length + 1)}`, at: nowOf(s), by: u.id });
  log(s, 'Planning recommendation recorded', u.id, r.clusterId ?? r.areaId, r.text.trim());
  return null;
}

// ---------- admin ----------
export function validateSettings(s: State, x: Settings): string[] {
  const e: string[] = [];
  const int = (v: number) => Number.isFinite(v);
  if (![x.highThreshold, x.criticalThreshold, x.lowBatteryPct].every((v) => int(v) && v >= 0 && v <= 100)) e.push('Thresholds must be between 0 and 100%.');
  if (!(x.criticalThreshold > x.highThreshold)) e.push('Critical threshold must be higher than the collection threshold.');
  if (x.highThreshold <= MEDIUM_FROM) e.push(`Collection threshold must be above ${MEDIUM_FROM}% (medium band starts at ${MEDIUM_FROM}%).`);
  if (![x.waitLimitMin, x.freshnessMin, x.ackTargetMin, x.completionTargetMin].every((v) => int(v) && v > 0)) e.push('All time values must be positive.');
  if (x.completionTargetMin <= x.ackTargetMin) e.push('Completion target must be longer than the acknowledgement target.');
  if (x.triggerMode === 'count') {
    if (!Number.isInteger(x.triggerCount) || x.triggerCount < 1) e.push('Cluster trigger count must be a whole number of at least 1.');
    const small = s.clusters.filter((c) => !c.archived && !c.triggerCountOverride && clusterBins(s, c.id).length < x.triggerCount);
    if (small.length) e.push(`Trigger count ${x.triggerCount} is not achievable for ${small.map((c) => c.id).join(', ')} (fewer bins).`);
  } else if (!(x.triggerProportion > 0 && x.triggerProportion <= 1)) e.push('Trigger proportion must be between 1% and 100%.');
  return e;
}

export function updateSettings(s: State, u: User, x: Settings): R {
  if (!can(u, 'admin.settings')) return 'Only administrators can change operational settings.';
  const errs = validateSettings(s, x);
  if (errs.length) return errs.join(' ');
  const changed = (Object.keys(x) as (keyof Settings)[]).filter((k) => x[k] !== s.settings[k]);
  s.settings = { ...x };
  log(s, 'Settings updated', u.id, 'settings', changed.map((k) => `${k}=${x[k]}`).join(', ') || 'no changes');
  notify(s, 'config', 'Operational settings updated', changed.join(', ') || 'No changes', { roles: ['admin'] });
  return null;
}

export function advanceClock(s: State, u: User, minutes: number): R {
  if (!can(u, 'admin.clock')) return 'Only administrators can advance the demo clock.';
  s.clockOffsetMs += minutes * MIN;
  log(s, 'Demo clock advanced', u.id, 'clock', `+${minutes} min (simulated time)`);
  return null;
}

export function upsertUser(s: State, u: User, x: User, isNew: boolean): R {
  if (!can(u, 'admin.users')) return 'Only administrators can manage users.';
  if (!x.name.trim() || !x.id.trim()) return 'Name and user ID are required.';
  if (!/^[\w.+-]+@pravah\.demo$/.test(x.id)) return 'Demo user IDs must end in @pravah.demo (fictional accounts only).';
  if (isNew && getUser(s, x.id)) return 'A user with this ID already exists.';
  if ((x.role === 'worker' || x.role === 'contractor') && !x.contractorId) return 'Workers and contractors need an assigned contractor.';
  if (x.role !== 'admin' && !x.areaIds.length) return 'Select at least one area.';
  if (x.id === u.id && (!x.active || x.role !== 'admin')) return 'You cannot deactivate or demote your own admin account.';
  if (isNew) s.users.push(x); else s.users = s.users.map((y) => (y.id === x.id ? x : y));
  log(s, isNew ? 'User created' : 'User updated', u.id, x.id, `${x.role}${x.active ? '' : ' (inactive)'}`);
  return null;
}

export function upsertBin(s: State, u: User, x: Pick<Bin, 'id' | 'label' | 'clusterId' | 'type' | 'deviceId'>, isNew: boolean): R {
  if (!can(u, 'admin.infra')) return 'Only administrators can manage infrastructure.';
  if (!x.id.trim() || !x.label.trim() || !x.deviceId.trim()) return 'Bin ID, location label and device ID are required.';
  if (isNew && getBin(s, x.id)) return 'Bin ID already exists. Bin IDs must be unique.';
  if (s.bins.some((b) => b.deviceId === x.deviceId && b.id !== x.id && !b.archived)) return 'This monitoring device is already associated with another bin.';
  if (!getCluster(s, x.clusterId)) return 'Choose a cluster.';
  if (isNew) {
    s.bins.push({ ...x, connection: 'online', battery: 100, calibration: 'ok', lastServiceAt: nowOf(s), fill: 0, lastReadingAt: null, lastCollectedAt: null, awaitingReadingSince: null, highSince: null });
  } else {
    const b = getBin(s, x.id)!;
    if (b.clusterId !== x.clusterId && s.tasks.some((t) => isActive(t) && t.binIds.includes(b.id))) return 'Bin has active tasks; finish them before moving it to another cluster.';
    Object.assign(b, x);
  }
  log(s, isNew ? 'Bin registered' : 'Bin updated', u.id, x.id, `${x.label} · device ${x.deviceId}`);
  return null;
}

export function archiveBin(s: State, u: User, id: string): R {
  if (!can(u, 'admin.infra')) return 'Only administrators can manage infrastructure.';
  const b = getBin(s, id);
  if (!b) return 'Bin not found.';
  if (s.tasks.some((t) => isActive(t) && t.binIds.includes(id))) return 'This bin has active collection tasks. Resolve them before archiving.';
  b.archived = true;
  log(s, 'Bin archived', u.id, id, 'History kept');
  return null;
}

export function upsertCluster(s: State, u: User, x: Pick<Cluster, 'id' | 'name' | 'areaId' | 'contractorId' | 'team'> & { triggerCountOverride?: number }, isNew: boolean): R {
  if (!can(u, 'admin.infra')) return 'Only administrators can manage infrastructure.';
  if (!x.id.trim() || !x.name.trim() || !x.team.trim()) return 'Cluster ID, name and team are required.';
  if (isNew && getCluster(s, x.id)) return 'Cluster ID already exists.';
  const ctr = getContractor(s, x.contractorId);
  if (!ctr || !ctr.areaIds.includes(x.areaId)) return 'Contractor is not assigned to this area.';
  if (x.triggerCountOverride != null && (!Number.isInteger(x.triggerCountOverride) || x.triggerCountOverride < 1)) return 'Trigger override must be a whole number ≥ 1.';
  if (!isNew && x.triggerCountOverride && x.triggerCountOverride > clusterBins(s, x.id).length) return 'Trigger override is larger than the number of bins in this cluster.';
  if (isNew) s.clusters.push({ ...x });
  else {
    const c = getCluster(s, x.id)!;
    if (c.contractorId !== x.contractorId && s.tasks.some((t) => isActive(t) && t.clusterId === c.id)) return 'Cluster has active tasks; resolve them before changing contractor.';
    Object.assign(c, x);
  }
  log(s, isNew ? 'Cluster created' : 'Cluster updated', u.id, x.id, `${x.name} · ${ctr.name}`);
  return null;
}

export function upsertArea(s: State, u: User, x: { id: string; name: string; ward: string }, isNew: boolean): R {
  if (!can(u, 'admin.infra')) return 'Only administrators can manage infrastructure.';
  if (!x.id.trim() || !x.name.trim() || !x.ward.trim()) return 'All fields are required.';
  if (isNew && getArea(s, x.id)) return 'Area ID already exists.';
  if (isNew) s.areas.push({ ...x, city: 'Mumbai' }); else Object.assign(getArea(s, x.id)!, x);
  log(s, isNew ? 'Area created' : 'Area updated', u.id, x.id, `${x.name} · ${x.ward}`);
  return null;
}

export function setContractorAreas(s: State, u: User, contractorId: string, areaIds: string[]): R {
  if (!can(u, 'admin.infra')) return 'Only administrators can manage infrastructure.';
  const c = getContractor(s, contractorId);
  if (!c) return 'Contractor not found.';
  const orphan = s.clusters.filter((k) => !k.archived && k.contractorId === contractorId && !areaIds.includes(k.areaId));
  if (orphan.length) return `Reassign ${orphan.map((k) => k.id).join(', ')} before removing that area.`;
  c.areaIds = areaIds;
  log(s, 'Contractor assignment updated', u.id, contractorId, areaIds.join(', '));
  return null;
}

// ---------- analytics (all derived from records) ----------
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function taskMetrics(s: State, tasks: Task[], now = nowOf(s)) {
  const acked = tasks.filter((t) => t.acknowledgedAt != null);
  const done = tasks.filter((t) => t.state === 'completed' || t.state === 'partial');
  const ackTimes = acked.map((t) => (t.acknowledgedAt! - taskBase(t)) / MIN).filter((x) => x >= 0);
  const doneTimes = done.map((t) => (t.completedAt! - taskBase(t)) / MIN).filter((x) => x >= 0);
  return {
    received: tasks.length,
    acknowledged: acked.length,
    completed: tasks.filter((t) => t.state === 'completed').length,
    partial: tasks.filter((t) => t.state === 'partial').length,
    cancelled: tasks.filter((t) => t.state === 'cancelled').length,
    unresolved: tasks.filter((t) => isActive(t)).length,
    overdueNow: tasks.filter((t) => isOverdue(s, t, now)).length,
    lateFinished: done.filter((t) => wasLate(s, t)).length,
    avgAckMin: avg(ackTimes),
    avgCompleteMin: avg(doneTimes),
    ackN: ackTimes.length,
    doneN: doneTimes.length,
  };
}

/** High / critical fill-level episodes per bin: counts transitions into the band within the reading history. */
export function fillEpisodes(s: State, binId: string, from: number, to: number) {
  const rs = s.readings.filter((r) => r.binId === binId && r.timestamp >= from && r.timestamp <= to).sort((a, b) => a.timestamp - b.timestamp);
  let high = 0, critical = 0, prevHigh = false, prevCrit = false;
  for (const r of rs) {
    const h = r.fillPercent >= s.settings.highThreshold;
    const c = r.fillPercent >= s.settings.criticalThreshold;
    if (h && !prevHigh) high++;
    if (c && !prevCrit) critical++;
    prevHigh = h; prevCrit = c;
  }
  return { high, critical, readings: rs.length };
}

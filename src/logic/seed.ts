// Fictional demonstration dataset for Khar and Santacruz East (Mumbai).
// Locations, assignments and people are invented for the prototype — not official BMC records.
import type { ActivityEvent, Bin, Cluster, Issue, Reading, State, Task, User } from './types';
import { MIN } from './engine';

export const DEMO_PASSWORD = 'pravah-demo';
export const STATE_VERSION = 3;

const H = 60 * MIN;
const DAY = 24 * H;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LABELS: Record<string, string[]> = {
  'KH-C01': ['Road 14 junction', 'Market lane entry', 'Chawl gate (east)', 'Bus stop side', 'Temple lane corner', 'Building row, north'],
  'KH-C02': ['Station approach', 'Linking lane bend', 'Chawl gate (west)', 'School lane', 'Garden corner', 'Service lane end'],
  'SE-C01': ['Service road stretch', 'Market square', 'Colony gate', 'Nullah bridge side', 'Residential lane 3', 'Community hall'],
  'SE-C02': ['Railway side lane', 'Chawl compound', 'Bazaar corner', 'Society gate', 'Hospital lane', 'Playground edge'],
};
const TYPES = ['1,100 L community bin', '660 L community bin', '1,100 L community bin', 'Roadside twin bin', '660 L community bin', '1,100 L community bin'];
// Relative waste pressure per bin (drives seeded history only).
const PRESSURE: Record<string, number[]> = {
  'KH-C01': [0.85, 0.95, 0.8, 1.0, 0.7, 0.6],
  'KH-C02': [1.05, 1.0, 1.1, 0.95, 1.05, 0.75],
  'SE-C01': [0.7, 0.9, 0.75, 0.85, 0.95, 0.6],
  'SE-C02': [0.9, 0.7, 1.18, 0.8, 0.95, 0.85],
};
// Current seeded fill levels (null = no valid reading).
const CURRENT: Record<string, number[]> = {
  'KH-C01': [40, 55, 30, 62, 45, 20],
  'KH-C02': [84, 81, 90, 70, 86, 55],
  'SE-C01': [35, 61, 48, 52, 70, 25],
  'SE-C02': [40, 55, 96, 30, 65, 45],
};

export function createSeed(t0 = Date.now()): State {
  const r = rng(20261202);
  const users: User[] = [
    { id: 'worker@pravah.demo', name: 'Ramesh Patil', role: 'worker', areaIds: ['A-KH'], contractorId: 'C-GL', team: 'Khar Team A', active: true, available: true },
    { id: 'worker2@pravah.demo', name: 'Sunita Kamble', role: 'worker', areaIds: ['A-KH'], contractorId: 'C-GL', team: 'Khar Team B', active: true, available: true },
    { id: 'worker5@pravah.demo', name: 'Vijay More', role: 'worker', areaIds: ['A-KH'], contractorId: 'C-GL', team: 'Khar Team C', active: true, available: false },
    { id: 'worker3@pravah.demo', name: 'Anil Jadhav', role: 'worker', areaIds: ['A-SE'], contractorId: 'C-SW', team: 'Santacruz Team A', active: true, available: true },
    { id: 'worker4@pravah.demo', name: 'Meena Shinde', role: 'worker', areaIds: ['A-SE'], contractorId: 'C-SW', team: 'Santacruz Team B', active: true, available: true },
    { id: 'contractor@pravah.demo', name: 'Prakash Shetty', role: 'contractor', areaIds: ['A-KH'], contractorId: 'C-GL', active: true },
    { id: 'contractor2@pravah.demo', name: 'Farida Shaikh', role: 'contractor', areaIds: ['A-SE'], contractorId: 'C-SW', active: true },
    { id: 'official@pravah.demo', name: 'Anjali Deshmukh', role: 'official', areaIds: ['A-KH', 'A-SE'], active: true },
    { id: 'admin@pravah.demo', name: 'Demo Administrator', role: 'admin', areaIds: ['A-KH', 'A-SE'], active: true },
  ];
  const clusters: Cluster[] = [
    { id: 'KH-C01', name: 'Khar Cluster 01', areaId: 'A-KH', contractorId: 'C-GL', team: 'Khar Team A' },
    { id: 'KH-C02', name: 'Khar Cluster 02', areaId: 'A-KH', contractorId: 'C-GL', team: 'Khar Team B' },
    { id: 'SE-C01', name: 'Santacruz East Cluster 01', areaId: 'A-SE', contractorId: 'C-SW', team: 'Santacruz Team A' },
    { id: 'SE-C02', name: 'Santacruz East Cluster 02', areaId: 'A-SE', contractorId: 'C-SW', team: 'Santacruz Team B' },
  ];
  const workersFor = (cid: string) => (cid.startsWith('KH') ? ['worker@pravah.demo', 'worker2@pravah.demo'] : ['worker3@pravah.demo', 'worker4@pravah.demo']);

  const bins: Bin[] = [];
  clusters.forEach((c, ci) =>
    LABELS[c.id].forEach((label, i) => {
      bins.push({
        id: `${c.id}-B0${i + 1}`, label, clusterId: c.id, type: TYPES[i], deviceId: `PRV-DEV-${ci + 1}${String(i + 1).padStart(2, '0')}`,
        connection: 'online', battery: Math.round(55 + r() * 40), calibration: 'ok', lastServiceAt: t0 - Math.round(10 + r() * 30) * DAY,
        fill: CURRENT[c.id][i], lastReadingAt: t0 - Math.round(2 + r() * 5) * MIN, lastCollectedAt: null, awaitingReadingSince: null, highSince: null,
      });
    }),
  );
  const bin = (id: string) => bins.find((b) => b.id === id)!;
  // Seeded device variety
  Object.assign(bin('SE-C01-B02'), { connection: 'offline', lastReadingAt: t0 - 3 * H - 12 * MIN, battery: 41 });
  Object.assign(bin('SE-C01-B05'), { connection: 'silent', lastReadingAt: t0 - 55 * MIN });
  Object.assign(bin('SE-C01-B04'), { battery: 14 });
  Object.assign(bin('KH-C02-B06'), { calibration: 'required' });

  // ---------- 14 days of seeded history ----------
  const readings: Reading[] = [];
  const tasks: Task[] = [];
  const issues: Issue[] = [];
  const activity: ActivityEvent[] = [];
  let rd = 0, hist = 0, iss = 0;
  const reading = (b: Bin, ts: number, fill: number) => {
    readings.push({
      id: `RDG-S${String(++rd).padStart(5, '0')}`, deviceId: b.deviceId, binId: b.id, timestamp: ts, distanceCm: Math.round(120 * (1 - fill / 100)),
      calibratedDepthCm: 120, fillPercent: fill, batteryPercent: b.battery, connectionState: 'online', dataSource: 'seed',
    });
  };
  const clamp = (x: number) => Math.max(2, Math.min(100, Math.round(x)));
  const startToday = new Date(t0);
  startToday.setHours(0, 0, 0, 0);
  const lastCollected: Record<string, number> = {};

  const histTask = (p: Partial<Task> & Pick<Task, 'source' | 'clusterId' | 'binIds' | 'createdAt' | 'reason'>, workerId: string, ackMin: number, doneMin: number, partialBin?: string) => {
    const c = clusters.find((x) => x.id === p.clusterId)!;
    const id = `PRV-HIS-${String(++hist).padStart(4, '0')}`;
    const base = p.scheduledFor ?? p.createdAt;
    const assignedAt = Math.min(base, p.createdAt + 2 * MIN);
    const acknowledgedAt = base + ackMin * MIN;
    const startedAt = acknowledgedAt + Math.round(3 + r() * 8) * MIN;
    const completedAt = base + doneMin * MIN;
    const outcomes: Task['outcomes'] = {};
    p.binIds.forEach((b) => (outcomes[b] = { outcome: 'collected', at: completedAt - 5 * MIN }));
    if (partialBin) outcomes[partialBin] = { outcome: 'unable', reason: 'access', note: 'Parked vehicles blocking the bin', at: completedAt - 5 * MIN };
    const cleanRoll = r();
    const t: Task = {
      id, priority: p.source === 'demand' ? 'high' : p.source === 'urgent' ? 'urgent' : 'normal', triggerBinIds: p.triggerBinIds ?? [], state: partialBin ? 'partial' : 'completed',
      assignedAt, acknowledgedAt, startedAt, completedAt, contractorId: c.contractorId, workerId, outcomes,
      cleanliness: { status: cleanRoll < 0.65 ? 'clean' : cleanRoll < 0.9 ? 'cleaned' : 'scattered', at: completedAt - 2 * MIN },
      delayReasons: [], oversightNotes: [], seed: true, reviewedAt: partialBin ? undefined : completedAt + 30 * MIN,
      history: [
        { at: p.createdAt, actorId: 'system', text: `Request created — ${p.reason}` },
        { at: assignedAt, actorId: c.contractorId === 'C-GL' ? 'contractor@pravah.demo' : 'contractor2@pravah.demo', text: 'Assigned' },
        { at: acknowledgedAt, actorId: workerId, text: 'Task acknowledged' },
        { at: startedAt, actorId: workerId, text: 'Collection started' },
        { at: completedAt, actorId: workerId, text: partialBin ? 'Partially completed' : 'Collection completed' },
      ],
      ...p,
    };
    tasks.push(t);
    p.binIds.forEach((b) => { if (b !== partialBin) lastCollected[b] = Math.max(lastCollected[b] ?? 0, completedAt); });
    return t;
  };

  for (let d = 14; d >= 1; d--) {
    const day = startToday.getTime() - d * DAY;
    for (const c of clusters) {
      const cb = bins.filter((b) => b.clusterId === c.id);
      const ws = workersFor(c.id);
      const p = PRESSURE[c.id];
      const weekend = new Date(day).getDay() === 0 || new Date(day).getDay() === 6;
      const load = weekend ? 1.1 : 1;
      // 07:30 overnight level, 08:30 scheduled route, 09:30 post-collection
      cb.forEach((b, i) => reading(b, day + 7.5 * H, clamp((55 + r() * 15) * p[i] * load)));
      const sched = histTask({ source: 'scheduled', clusterId: c.id, binIds: cb.map((b) => b.id), createdAt: day + 6 * H, scheduledFor: day + 8.5 * H, reason: 'Regular scheduled morning collection' },
        ws[d % 2], Math.round(2 + r() * 10), Math.round(35 + r() * 30));
      void sched;
      cb.forEach((b) => reading(b, day + 9.75 * H, clamp(4 + r() * 10)));
      cb.forEach((b, i) => reading(b, day + 13.5 * H, clamp((30 + r() * 15) * p[i] * load)));
      const evening = cb.map((_, i) => clamp((70 + r() * 18) * p[i] * load));
      cb.forEach((b, i) => reading(b, day + 18 * H, evening[i]));
      const highIdx = evening.map((f, i) => (f >= 80 ? i : -1)).filter((i) => i >= 0);
      const forcePartial = d === 1 && c.id === 'KH-C02';
      let collectedEvening = false;
      if (highIdx.length >= 4 || forcePartial) {
        const created = day + 18 * H + 2 * MIN;
        const ack = Math.round(3 + r() * (c.id === 'SE-C02' ? 26 : 14));
        const done = Math.round(32 + r() * (c.id === 'SE-C02' ? 70 : 40));
        const partial = forcePartial ? 'KH-C02-B04' : r() < 0.1 ? cb[Math.floor(r() * 6)].id : undefined;
        const t = histTask({ source: 'demand', clusterId: c.id, binIds: cb.map((b) => b.id), triggerBinIds: highIdx.map((i) => cb[i].id), createdAt: created,
          reason: `${Math.max(highIdx.length, 4)} of 6 monitored bins reached 80% or more (trigger: 4)` }, ws[(d + 1) % 2], ack, done, partial);
        if (partial) {
          issues.push({ id: `PRV-ISS-S${++iss}`, type: 'collection_incomplete', clusterId: c.id, binId: partial, taskId: t.id, contractorId: c.contractorId,
            description: `${t.id}: ${partial} not collected (access obstruction).`, reportedBy: t.workerId!, createdAt: t.completedAt!, status: forcePartial ? 'in_review' : 'resolved',
            resolvedAt: forcePartial ? undefined : t.completedAt! + 14 * H, seed: true,
            actions: [{ at: t.completedAt!, actorId: t.workerId!, text: 'Issue reported' }, ...(forcePartial ? [{ at: t.completedAt! + 40 * MIN, actorId: 'contractor@pravah.demo', text: 'Under review' }] : [{ at: t.completedAt! + 14 * H, actorId: 'system', text: 'Resolved after verification: collected on next scheduled route' }])] });
        }
        collectedEvening = true;
      } else {
        // critical bins trigger urgent single-bin collection
        evening.forEach((f, i) => {
          if (f >= 95) {
            histTask({ source: 'urgent', clusterId: c.id, binIds: [cb[i].id], triggerBinIds: [cb[i].id], createdAt: day + 18 * H + 1 * MIN,
              reason: `${cb[i].id} reached critical fill level (${f}%)` }, ws[d % 2], Math.round(4 + r() * 20), Math.round(25 + r() * 50));
          }
        });
      }
      cb.forEach((b, i) => reading(b, day + 21.5 * H, collectedEvening ? clamp(6 + r() * 10) : clamp(Math.min(100, evening[i] + 6 + r() * 6))));
    }
  }
  // Today's earlier reading + current reading
  for (const b of bins) {
    const cur = CURRENT[b.clusterId][Number(b.id.slice(-1)) - 1];
    reading(b, t0 - 3 * H, clamp(cur * 0.55));
    if (b.connection === 'online') reading(b, b.lastReadingAt!, cur);
    else reading(b, b.lastReadingAt!, cur);
    b.lastCollectedAt = lastCollected[b.id] ?? null;
    if (b.fill >= 80 && b.connection === 'online') b.highSince = t0 - (b.clusterId === 'SE-C02' ? 30 : 40) * MIN;
  }

  // Seeded issues with history
  const seedIssue = (x: Omit<Issue, 'id' | 'seed'>) => issues.push({ ...x, id: `PRV-ISS-S${++iss}`, seed: true });
  seedIssue({ type: 'overflow_reported', clusterId: 'SE-C02', binId: 'SE-C02-B03', contractorId: 'C-SW', reportedBy: 'worker4@pravah.demo', createdAt: t0 - 5 * DAY - 3 * H,
    description: 'Waste spilling around the bin on arrival (reported overflow).', status: 'resolved', resolvedAt: t0 - 5 * DAY,
    actions: [{ at: t0 - 5 * DAY - 3 * H, actorId: 'worker4@pravah.demo', text: 'Issue reported' }, { at: t0 - 5 * DAY, actorId: 'contractor2@pravah.demo', text: 'Resolved after verification: area cleared' }] });
  seedIssue({ type: 'overflow_reported', clusterId: 'SE-C02', binId: 'SE-C02-B03', contractorId: 'C-SW', reportedBy: 'worker3@pravah.demo', createdAt: t0 - 11 * DAY,
    description: 'Overflow observed before the evening collection (reported overflow).', status: 'resolved', resolvedAt: t0 - 11 * DAY + 4 * H,
    actions: [{ at: t0 - 11 * DAY, actorId: 'worker3@pravah.demo', text: 'Issue reported' }, { at: t0 - 11 * DAY + 4 * H, actorId: 'contractor2@pravah.demo', text: 'Resolved after verification' }] });
  seedIssue({ type: 'bin_damage', clusterId: 'SE-C02', binId: 'SE-C02-B01', contractorId: 'C-SW', reportedBy: 'worker3@pravah.demo', createdAt: t0 - 10 * DAY,
    description: 'Lid hinge broken.', status: 'resolved', resolvedAt: t0 - 8 * DAY,
    actions: [{ at: t0 - 10 * DAY, actorId: 'worker3@pravah.demo', text: 'Issue reported' }, { at: t0 - 8 * DAY, actorId: 'contractor2@pravah.demo', text: 'Resolved after verification: lid replaced' }] });
  seedIssue({ type: 'bin_damage', clusterId: 'SE-C02', binId: 'SE-C02-B01', contractorId: 'C-SW', reportedBy: 'worker4@pravah.demo', createdAt: t0 - 2 * DAY,
    description: 'Wheel broken, bin tilting.', status: 'assigned', maintenanceAssignee: 'Ward workshop (demo)',
    actions: [{ at: t0 - 2 * DAY, actorId: 'worker4@pravah.demo', text: 'Issue reported' }, { at: t0 - 2 * DAY + 2 * H, actorId: 'contractor2@pravah.demo', text: 'Maintenance assigned to Ward workshop (demo)' }] });
  seedIssue({ type: 'low_battery', clusterId: 'KH-C01', binId: 'KH-C01-B06', contractorId: 'C-GL', reportedBy: 'system', createdAt: t0 - 7 * DAY,
    description: 'Battery at 18% on PRV-DEV-106.', status: 'resolved', resolvedAt: t0 - 6 * DAY,
    actions: [{ at: t0 - 7 * DAY, actorId: 'system', text: 'Automated device warning created' }, { at: t0 - 6 * DAY, actorId: 'contractor@pravah.demo', text: 'Resolved after verification: battery pack replaced' }] });
  seedIssue({ type: 'surrounding_waste', clusterId: 'KH-C02', binId: 'KH-C02-B03', contractorId: 'C-GL', reportedBy: 'worker2@pravah.demo', createdAt: t0 - 3 * DAY,
    description: 'Loose waste bags left beside the bin.', status: 'resolved', resolvedAt: t0 - 3 * DAY + 2 * H,
    actions: [{ at: t0 - 3 * DAY, actorId: 'worker2@pravah.demo', text: 'Issue reported' }, { at: t0 - 3 * DAY + 2 * H, actorId: 'contractor@pravah.demo', text: 'Resolved after verification: area cleaned' }] });
  seedIssue({ type: 'calibration', clusterId: 'KH-C02', binId: 'KH-C02-B06', contractorId: 'C-GL', reportedBy: 'system', createdAt: t0 - 1 * DAY,
    description: 'Readings drift after rain; recalibration suggested for PRV-DEV-206.', status: 'open',
    actions: [{ at: t0 - 1 * DAY, actorId: 'system', text: 'Automated device warning created' }] });
  seedIssue({ type: 'sensor_offline', clusterId: 'SE-C01', binId: 'SE-C01-B02', contractorId: 'C-SW', reportedBy: 'system', createdAt: t0 - 3 * H,
    description: 'Monitoring device PRV-DEV-302 is offline. Bin condition unknown — manual inspection required.', status: 'open',
    actions: [{ at: t0 - 3 * H, actorId: 'system', text: 'Automated device warning created' }] });

  // ---------- current active requests ----------
  const kh2 = bins.filter((b) => b.clusterId === 'KH-C02').map((b) => b.id);
  const kh1 = bins.filter((b) => b.clusterId === 'KH-C01').map((b) => b.id);
  const mk = (x: Partial<Task> & Pick<Task, 'id' | 'source' | 'priority' | 'clusterId' | 'binIds' | 'reason' | 'state' | 'createdAt' | 'contractorId'>): Task => ({
    triggerBinIds: [], outcomes: {}, delayReasons: [], oversightNotes: [], history: [{ at: x.createdAt, actorId: 'system', text: `Request created — ${x.reason}` }], ...x,
  });
  const r1 = mk({ id: 'PRV-REQ-001', source: 'demand', priority: 'high', clusterId: 'KH-C02', binIds: kh2, triggerBinIds: ['KH-C02-B01', 'KH-C02-B02', 'KH-C02-B03', 'KH-C02-B05'],
    reason: '4 of 6 monitored bins reached 80% or more (trigger: 4)', state: 'acknowledged', createdAt: t0 - 28 * MIN, assignedAt: t0 - 24 * MIN, acknowledgedAt: t0 - 20 * MIN,
    contractorId: 'C-GL', workerId: 'worker@pravah.demo' });
  r1.history.push({ at: t0 - 24 * MIN, actorId: 'contractor@pravah.demo', text: 'Assigned to Ramesh Patil' }, { at: t0 - 20 * MIN, actorId: 'worker@pravah.demo', text: 'Task acknowledged' });
  const r2 = mk({ id: 'PRV-REQ-002', source: 'urgent', priority: 'urgent', clusterId: 'SE-C02', binIds: ['SE-C02-B03'], triggerBinIds: ['SE-C02-B03'],
    reason: 'SE-C02-B03 reached critical fill level (96%) — collect without waiting for the rest of the cluster', state: 'new', createdAt: t0 - 22 * MIN, contractorId: 'C-SW' });
  const r3 = mk({ id: 'PRV-REQ-003', source: 'scheduled', priority: 'normal', clusterId: 'KH-C01', binIds: kh1, reason: 'Regular scheduled evening collection',
    state: 'assigned', createdAt: t0 - 6 * H, scheduledFor: t0 + 3 * H, assignedAt: t0 - 6 * H, contractorId: 'C-GL', workerId: 'worker2@pravah.demo' });
  r3.history.push({ at: t0 - 6 * H, actorId: 'contractor@pravah.demo', text: 'Assigned to Sunita Kamble' });
  const r4 = mk({ id: 'PRV-REQ-004', source: 'scheduled', priority: 'normal', clusterId: 'KH-C02', binIds: kh2, reason: 'Regular scheduled morning collection',
    state: 'assigned', createdAt: t0 - 2 * H, scheduledFor: t0 + 16 * H, assignedAt: t0 - 2 * H, contractorId: 'C-GL', workerId: 'worker@pravah.demo' });
  r4.history.push({ at: t0 - 2 * H, actorId: 'contractor@pravah.demo', text: 'Assigned to Ramesh Patil' });
  tasks.push(r1, r2, r3, r4);

  let ev = 0;
  const act = (at: number, type: string, actorId: string, entity: string, details: string) =>
    activity.push({ id: `EVT-S${String(++ev).padStart(4, '0')}`, at, type, actorId, entity, details, seed: true });
  act(t0 - 6 * H, 'Request assigned', 'contractor@pravah.demo', 'PRV-REQ-003', 'Scheduled route assigned to Sunita Kamble');
  act(t0 - 3 * H - 12 * MIN, 'Device status changed', 'system', 'PRV-DEV-302', 'SE-C01-B02 stopped reporting (offline)');
  act(t0 - 30 * MIN, 'Collection demand identified', 'system', 'KH-C02', '4 of 6 monitored bins have reached 80%.');
  act(t0 - 28 * MIN, 'Collection request generated', 'system', 'PRV-REQ-001', 'Khar Cluster 02 demand-triggered request');
  act(t0 - 24 * MIN, 'Request assigned', 'contractor@pravah.demo', 'PRV-REQ-001', 'Assigned to Ramesh Patil');
  act(t0 - 22 * MIN, 'Collection request generated', 'system', 'PRV-REQ-002', 'SE-C02-B03 critical (96%) — urgent individual-bin request');
  act(t0 - 20 * MIN, 'Task acknowledged', 'worker@pravah.demo', 'PRV-REQ-001', 'Khar Cluster 02');
  act(t0 - 1 * MIN, 'Demo data seeded', 'system', 'demo', '14 days of fictional history for 4 clusters / 24 bins');

  const state: State = {
    version: STATE_VERSION,
    seededAt: t0,
    clockOffsetMs: 0,
    settings: {
      highThreshold: 80, criticalThreshold: 95, triggerMode: 'count', triggerCount: 4, triggerProportion: 0.67,
      waitLimitMin: 120, freshnessMin: 30, ackTargetMin: 15, completionTargetMin: 60, lowBatteryPct: 20, heartbeat: true, requirePhoto: false,
    },
    areas: [
      { id: 'A-KH', name: 'Khar', ward: 'H/West ward', city: 'Mumbai' },
      { id: 'A-SE', name: 'Santacruz East', ward: 'H/East ward', city: 'Mumbai' },
    ],
    contractors: [
      { id: 'C-GL', name: 'Greenline Collection Services', areaIds: ['A-KH'] },
      { id: 'C-SW', name: 'Sahyog Waste Logistics', areaIds: ['A-SE'] },
    ],
    users, clusters, bins, readings, tasks, issues, activity,
    notifications: [
      { id: 'NTF-S1', at: t0 - 24 * MIN, category: 'assignment', title: 'New task: Khar Cluster 02', body: 'PRV-REQ-001 · 6 bins · High priority', audience: { userIds: ['worker@pravah.demo'] }, link: { kind: 'task', id: 'PRV-REQ-001' }, readBy: ['worker@pravah.demo'] },
      { id: 'NTF-S2', at: t0 - 2 * H, category: 'assignment', title: 'New task: Khar Cluster 02', body: 'PRV-REQ-004 · scheduled morning route', audience: { userIds: ['worker@pravah.demo'] }, link: { kind: 'task', id: 'PRV-REQ-004' }, readBy: [] },
      { id: 'NTF-S3', at: t0 - 28 * MIN, category: 'request', title: 'New collection request: Khar Cluster 02', body: 'PRV-REQ-001 · 4 of 6 monitored bins reached 80% or more', audience: { contractorIds: ['C-GL'] }, link: { kind: 'task', id: 'PRV-REQ-001' }, readBy: ['contractor@pravah.demo'] },
      { id: 'NTF-S4', at: t0 - 22 * MIN, category: 'urgent', title: 'Urgent collection: Santacruz East Cluster 02', body: 'PRV-REQ-002 · SE-C02-B03 reached critical fill level (96%)', audience: { contractorIds: ['C-SW'] }, link: { kind: 'task', id: 'PRV-REQ-002' }, readBy: [] },
      { id: 'NTF-S5', at: t0 - 3 * H, category: 'maintenance', title: 'Device warning: SE-C01-B02', body: 'Monitoring device PRV-DEV-302 is offline.', audience: { contractorIds: ['C-SW'], roles: ['admin'] }, link: { kind: 'bin', id: 'SE-C01-B02' }, readBy: [] },
    ],
    recommendations: [],
    counters: { req: 4, iss: 0, evt: 0, ntf: 0, rdg: 0 },
  };
  return state;
}

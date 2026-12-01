// Functional acceptance tests for the Pravah collection engine. Run: npm test
import { createSeed } from '../src/logic/seed';
import * as E from '../src/logic/engine';
import type { State } from '../src/logic/types';

let pass = 0, fail = 0;
function check(name: string, ok: boolean, extra = '') {
  if (ok) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); }
}
const fresh = (): State => createSeed(Date.now());
const U = (s: State, id: string) => E.getUser(s, id)!;
const admin = (s: State) => U(s, 'admin@pravah.demo');
const ctr = (s: State) => U(s, 'contractor@pravah.demo');
const wkr = (s: State) => U(s, 'worker@pravah.demo');
const set = (s: State, cid: string, fills: number[]) =>
  E.applyReadings(s, 'admin@pravah.demo', cid, fills.map((f, i) => ({ binId: `${cid}-B0${i + 1}`, fill: f, connection: 'online' as const })));
const activeFor = (s: State, cid: string) => s.tasks.filter((t) => E.isActive(t) && t.clusterId === cid && t.source !== 'scheduled');

console.log('Pravah engine acceptance tests');
{
  const s = fresh();
  E.tick(s);
  check('Seed: 4 clusters, 24 bins, history present', s.clusters.length === 4 && s.bins.length === 24 && s.tasks.filter((t) => t.seed).length > 50);
  check('Seed: KH-C01 starts without demand', !E.evaluate(s, 'KH-C01').demand && activeFor(s, 'KH-C01').length === 0);
}
{
  const s = fresh();
  set(s, 'KH-C01', [92, 85, 88, 45, 45, 30]);
  check('T03 three of six at 80% does not create a cluster request', activeFor(s, 'KH-C01').length === 0);
  set(s, 'KH-C01', [92, 85, 88, 82, 45, 30]);
  const a = activeFor(s, 'KH-C01');
  check('T04 four of six creates exactly one request', a.length === 1 && a[0].source === 'demand', JSON.stringify(a.map((t) => t.id)));
  set(s, 'KH-C01', [93, 86, 89, 84, 50, 31]);
  set(s, 'KH-C01', [94, 87, 90, 85, 81, 32]);
  check('T05 repeated updates do not duplicate', activeFor(s, 'KH-C01').length === 1);
  set(s, 'KH-C01', [97, 87, 90, 85, 81, 32]);
  const b = activeFor(s, 'KH-C01');
  check('T06a critical bin escalates existing request (no duplicate)', b.length === 1 && b[0].priority === 'urgent' && b[0].history.some((h) => h.text.includes('Escalated')));

  // T07–T12 workflow
  const t = b[0];
  check('T18a worker cannot assign', E.assignTask(s, wkr(s), t.id, 'worker@pravah.demo') !== null);
  check('T18b contractor cannot assign to a worker from another area', E.assignTask(s, ctr(s), t.id, 'worker3@pravah.demo') !== null);
  check('T18c contractor cannot assign an unavailable worker', E.assignTask(s, ctr(s), t.id, 'worker5@pravah.demo') !== null);
  check('T07 contractor assigns eligible task', E.assignTask(s, ctr(s), t.id, 'worker@pravah.demo') === null && t.state === 'assigned');
  check('Worker cannot start before acknowledging', E.startTask(s, wkr(s), t.id) !== null);
  check('T08 assigned worker sees and acknowledges task', E.visibleTasks(s, wkr(s)).some((x) => x.id === t.id) && E.acknowledgeTask(s, wkr(s), t.id) === null);
  check('Other worker cannot acknowledge', E.acknowledgeTask(s, U(s, 'worker2@pravah.demo'), t.id) !== null);
  check('T09 start collection', E.startTask(s, wkr(s), t.id) === null && t.state === 'in_progress');
  check('Exception requires a reason', E.recordOutcome(s, wkr(s), t.id, 'KH-C01-B01', 'unable') !== null);
  t.binIds.slice(0, 5).forEach((bid) => E.recordOutcome(s, wkr(s), t.id, bid, 'collected'));
  E.setCleanliness(s, wkr(s), t.id, 'clean');
  check('T10 cannot complete with missing outcomes', E.completeTask(s, wkr(s), t.id) !== null && t.state === 'in_progress');
  E.recordOutcome(s, wkr(s), t.id, 'KH-C01-B06', 'unable', 'access');
  check('T12 completes as partial and retains unresolved outcome', E.completeTask(s, wkr(s), t.id) === null && t.state === 'partial' && t.outcomes['KH-C01-B06'].outcome === 'unable');
  check('Partial creates collection-incomplete issue for contractor', E.visibleIssues(s, ctr(s)).some((i) => i.type === 'collection_incomplete' && i.taskId === t.id));
  check('T11 finished task visible to contractor and official', E.visibleTasks(s, ctr(s)).includes(t) && E.visibleTasks(s, U(s, 'official@pravah.demo')).includes(t));
  check('Completed task cannot be cancelled / reopened silently', E.cancelTask(s, ctr(s), t.id, 'x') !== null);
  const fu = E.createFollowUp(s, ctr(s), t.id);
  check('Follow-up is a new traceable record', typeof fu === 'object' && E.getTask(s, fu.id)!.followUpOf === t.id && E.getTask(s, fu.id)!.binIds.join() === 'KH-C01-B06');
  check('Bins awaiting post-collection reading', E.getBin(s, 'KH-C01-B01')!.awaitingReadingSince != null);
  const r = set(s, 'KH-C01', [8, 6, 90, 5, 4, 30]);
  check('Post-collection: high reading creates discrepancy issue, record unchanged', s.issues.some((i) => i.type === 'discrepancy' && i.binId === 'KH-C01-B03') && t.state === 'partial', r.lines.join(' | '));
}
{
  const s = fresh();
  set(s, 'KH-C01', [97, 35, 40, 50, 30, 25]);
  const a = activeFor(s, 'KH-C01');
  check('T06b single critical bin creates urgent individual request without waiting', a.length === 1 && a[0].source === 'urgent' && a[0].binIds.length === 1);
  set(s, 'KH-C01', [98, 35, 40, 50, 30, 25]);
  check('Critical re-reading does not duplicate', activeFor(s, 'KH-C01').length === 1);
}
{
  const s = fresh();
  E.tick(s);
  const r2 = E.getTask(s, 'PRV-REQ-002')!;
  check('T13a seeded unacknowledged request flagged ack-overdue', E.isAckOverdue(s, r2) && r2.ackOverdueLogged === true);
  E.advanceClock(s, admin(s), 65);
  E.tick(s);
  check('T13b overdue request remains active and visible to official', E.isOverdue(s, r2) && E.isActive(r2) &&
    E.visibleNotifications(s, U(s, 'official@pravah.demo')).some((n) => n.category === 'overdue'));
  check('Contractor notified about overdue', E.visibleNotifications(s, U(s, 'contractor2@pravah.demo')).some((n) => n.category === 'overdue' && n.link?.id === 'PRV-REQ-002'));
}
{
  const s = fresh();
  E.tick(s);
  check('T14 offline device is unknown, not empty', E.binStatus(s, E.getBin(s, 'SE-C01-B02')!) === 'unknown');
  check('T14b silent stale device is unknown', E.binStatus(s, E.getBin(s, 'SE-C01-B05')!) === 'unknown' && E.unknownReason(s, E.getBin(s, 'SE-C01-B05')!) === 'Reading outdated');
  check('Coverage reported incomplete', E.evaluate(s, 'SE-C01').coverage !== 'full');
  // B02 offline and B05 silent: their readings cannot arrive
  E.applyReadings(s, 'admin@pravah.demo', 'SE-C01', [1, 2, 3, 4, 5, 6].map((i) => ({ binId: `SE-C01-B0${i}`, fill: 85 })));
  check('Offline bins excluded from trigger count', E.evaluate(s, 'SE-C01').highIds.length === 4);
  const rep = E.reportIssue(s, U(s, 'worker3@pravah.demo'), { clusterId: 'SE-C02', binId: 'SE-C02-B02', type: 'access', description: 'Cart blocking' });
  check('T15 worker report appears in contractor issue list', typeof rep === 'object' && E.visibleIssues(s, U(s, 'contractor2@pravah.demo')).some((i) => i.id === rep.id));
  check('Worker cannot report outside assigned area', typeof E.reportIssue(s, wkr(s), { clusterId: 'SE-C02', type: 'access', description: 'x' }) === 'string');
  const off = s.issues.find((i) => i.type === 'sensor_offline' && i.binId === 'SE-C01-B02' && i.status !== 'resolved')!;
  const n = off.actions.length;
  check('T16 maintenance resolution updates device, keeps history',
    E.issueAction(s, U(s, 'contractor2@pravah.demo'), off.id, 'resolve', 'Device reset on site') === null &&
    E.getBin(s, 'SE-C01-B02')!.connection === 'online' && off.actions.length > n && off.status === 'resolved' &&
    E.binStatus(s, E.getBin(s, 'SE-C01-B02')!) === 'unknown');
  check('Contractor cannot manage another contractor’s issue', E.issueAction(s, ctr(s), off.id, 'review', '') !== null);
}
{
  const s = fresh();
  const st = { ...s.settings, triggerCount: 3 };
  check('T18 contractor cannot change settings', E.updateSettings(s, ctr(s), st) !== null);
  check('Validation: critical must exceed high', E.updateSettings(s, admin(s), { ...s.settings, criticalThreshold: 70 }) !== null);
  check('Validation: trigger must be achievable', E.updateSettings(s, admin(s), { ...s.settings, triggerCount: 7 }) !== null);
  check('T17a admin config saves', E.updateSettings(s, admin(s), st) === null);
  set(s, 'KH-C01', [92, 85, 88, 45, 45, 30]);
  check('T17b changed trigger (3) now generates request', activeFor(s, 'KH-C01').length === 1);
  E.updateSettings(s, admin(s), { ...s.settings, triggerMode: 'proportion', triggerProportion: 1 });
  set(s, 'KH-C02', [92, 85, 88, 82, 81, 30]);
  check('Proportion trigger supported', E.evaluate(s, 'KH-C02').required === 6 && !E.evaluate(s, 'KH-C02').demand);
}
{
  const s = fresh();
  set(s, 'KH-C01', [85, 35, 40, 50, 30, 25]);
  E.advanceClock(s, admin(s), 125);
  E.tick(s);
  const t = activeFor(s, 'KH-C01');
  check('Waiting-time safeguard creates timed request after 120 min', t.length === 1 && t[0].source === 'timed');
  E.tick(s);
  check('Safeguard does not duplicate', activeFor(s, 'KH-C01').length === 1);
}
{
  const s = fresh();
  const n = s.bins.length;
  check('Duplicate bin IDs rejected', E.upsertBin(s, admin(s), { id: 'KH-C01-B01', label: 'x', clusterId: 'KH-C01', type: 't', deviceId: 'D-NEW' }, true) !== null);
  check('Archive blocked with active tasks', E.archiveBin(s, admin(s), 'KH-C02-B01') !== null);
  check('Add bin works', E.upsertBin(s, admin(s), { id: 'KH-C01-B07', label: 'New corner', clusterId: 'KH-C01', type: '660 L', deviceId: 'D-NEW' }, true) === null && s.bins.length === n + 1);
  const ev = E.evaluate(s, 'KH-C01');
  check('Clusters of other sizes supported', ev.total === 7);
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) (globalThis as unknown as { process: { exit: (n: number) => void } }).process.exit(1);

// Pravah shared data model. Every screen reads from one State object (single source of truth).

export type Role = 'worker' | 'contractor' | 'official' | 'admin';
export type Lang = 'en' | 'hi' | 'mr';

export interface User {
  id: string; // login id / work email
  name: string;
  role: Role;
  areaIds: string[]; // operational areas the user may see
  contractorId?: string; // workers + contractor users
  team?: string; // collection team label for workers
  active: boolean;
  available?: boolean; // worker availability
  lang?: Lang;
}

export interface Area {
  id: string;
  name: string; // neighbourhood, e.g. Khar
  ward: string; // municipal ward label (demo)
  city: string;
  archived?: boolean;
}

export interface Contractor {
  id: string;
  name: string;
  areaIds: string[];
}

export interface Cluster {
  id: string;
  name: string;
  areaId: string;
  contractorId: string;
  team: string;
  /** Optional per-cluster override of the trigger count. */
  triggerCountOverride?: number;
  archived?: boolean;
}

/** online = reporting; offline = device reports no connection; silent = device registered online but no new readings (stale). */
export type Connection = 'online' | 'offline' | 'silent';

export interface Bin {
  id: string;
  label: string;
  clusterId: string;
  type: string;
  deviceId: string;
  connection: Connection;
  battery: number | null;
  calibration: 'ok' | 'required';
  lastServiceAt: number | null;
  fill: number; // last received estimated fill %
  lastReadingAt: number | null;
  lastCollectedAt: number | null;
  /** Set when a worker reports collection; cleared when a new reading arrives. */
  awaitingReadingSince: number | null;
  /** When the bin's latest valid reading first crossed the high-fill threshold. */
  highSince: number | null;
  archived?: boolean;
}

export type DataSource = 'seed' | 'simulated' | 'device';

/** Proposed future sensor payload; current prototype only produces seed/simulated readings. */
export interface Reading {
  id: string;
  deviceId: string;
  binId: string;
  timestamp: number;
  distanceCm: number | null;
  calibratedDepthCm: number;
  fillPercent: number;
  batteryPercent: number | null;
  connectionState: Connection;
  dataSource: DataSource;
}

export type TaskSource = 'scheduled' | 'demand' | 'urgent' | 'timed' | 'manual';
export type TaskState =
  | 'new'
  | 'assigned'
  | 'acknowledged'
  | 'in_progress'
  | 'completed'
  | 'partial'
  | 'blocked'
  | 'cancelled';
export type Priority = 'normal' | 'high' | 'urgent';
export type BinOutcome = 'collected' | 'partial' | 'unable' | 'not_required';
export type OutcomeReason = 'access' | 'capacity' | 'damaged' | 'unsafe' | 'delay' | 'other';
export type Cleanliness = 'clean' | 'scattered' | 'cleaned' | 'needs_cleaning';

export interface OutcomeRecord {
  outcome: BinOutcome;
  reason?: OutcomeReason;
  note?: string;
  at: number;
}

export interface Attachment {
  name: string;
  dataUrl: string;
}

export interface LogEntry {
  at: number;
  actorId: string; // user id or 'system'
  text: string;
}

export interface Task {
  id: string;
  source: TaskSource;
  priority: Priority;
  clusterId: string;
  binIds: string[];
  triggerBinIds: string[];
  reason: string;
  state: TaskState;
  createdAt: number;
  scheduledFor?: number;
  assignedAt?: number;
  acknowledgedAt?: number;
  startedAt?: number;
  completedAt?: number;
  cancelledAt?: number;
  contractorId: string;
  workerId?: string;
  outcomes: Record<string, OutcomeRecord>;
  cleanliness?: { status: Cleanliness; note?: string; attachment?: Attachment; at: number };
  completionNote?: string;
  blockedReason?: string;
  delayReasons: LogEntry[];
  oversightNotes: LogEntry[];
  flagged?: boolean;
  followUpOf?: string;
  followUpId?: string;
  reviewedAt?: number;
  ackOverdueLogged?: boolean;
  completionOverdueLogged?: boolean;
  history: LogEntry[];
  seed?: boolean;
}

export type IssueType =
  | 'sensor_offline'
  | 'stale_reading'
  | 'low_battery'
  | 'calibration'
  | 'inaccurate'
  | 'bin_damage'
  | 'access'
  | 'sensor_problem'
  | 'surrounding_waste'
  | 'vehicle'
  | 'collection_incomplete'
  | 'cleanliness_unresolved'
  | 'discrepancy'
  | 'cleaning_required'
  | 'replacement_required'
  | 'overflow_reported'
  | 'other';

export type IssueStatus = 'open' | 'in_review' | 'assigned' | 'resolved' | 'escalated';

export interface Issue {
  id: string;
  type: IssueType;
  clusterId: string;
  binId?: string;
  taskId?: string;
  contractorId: string;
  description: string;
  reportedBy: string; // user id or 'system'
  createdAt: number;
  status: IssueStatus;
  maintenanceAssignee?: string;
  resolvedAt?: number;
  evidence?: Attachment;
  flagged?: boolean;
  actions: LogEntry[];
  seed?: boolean;
}

export type NotifCategory =
  | 'request'
  | 'assignment'
  | 'urgent'
  | 'delayed_ack'
  | 'overdue'
  | 'maintenance'
  | 'incomplete'
  | 'service'
  | 'config';

export interface NotifAudience {
  roles?: Role[];
  userIds?: string[];
  contractorIds?: string[]; // contractor users of these contractors
  areaIds?: string[]; // officials restricted to areas
}

export interface Notification {
  id: string;
  at: number;
  category: NotifCategory;
  title: string;
  body: string;
  link?: { kind: 'task' | 'bin' | 'cluster' | 'issue'; id: string };
  audience: NotifAudience;
  readBy: string[];
}

export interface ActivityEvent {
  id: string;
  at: number;
  type: string;
  actorId: string;
  entity: string;
  details: string;
  seed?: boolean;
}

export interface Settings {
  highThreshold: number;
  criticalThreshold: number;
  triggerMode: 'count' | 'proportion';
  triggerCount: number;
  triggerProportion: number; // 0..1
  waitLimitMin: number;
  freshnessMin: number;
  ackTargetMin: number;
  completionTargetMin: number;
  lowBatteryPct: number;
  heartbeat: boolean; // simulated: online devices re-confirm their reading periodically
  requirePhoto: boolean;
}

export interface Recommendation {
  id: string;
  at: number;
  by: string;
  areaId: string;
  clusterId?: string;
  category: 'frequency' | 'placement' | 'equipment' | 'resources' | 'other';
  text: string;
}

export interface SimResult {
  at: number;
  clusterId: string;
  lines: string[];
  taskIds: string[];
}

export interface State {
  version: number;
  seededAt: number;
  clockOffsetMs: number;
  settings: Settings;
  areas: Area[];
  contractors: Contractor[];
  users: User[];
  clusters: Cluster[];
  bins: Bin[];
  readings: Reading[];
  tasks: Task[];
  issues: Issue[];
  notifications: Notification[];
  activity: ActivityEvent[];
  recommendations: Recommendation[];
  counters: Record<'req' | 'iss' | 'evt' | 'ntf' | 'rdg', number>;
  lastSim?: SimResult;
}

export type BinStatus = 'low' | 'medium' | 'high' | 'critical' | 'unknown';

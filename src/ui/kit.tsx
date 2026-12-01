import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, Bell, CheckCircle2, ChevronRight, CircleDashed, Clock, Info, Inbox, WifiOff, X,
} from 'lucide-react';
import type { Bin, BinStatus, Priority, State, Task, TaskSource, TaskState } from '../logic/types';
import * as E from '../logic/engine';
import { useAppState, useMe, run, type Result } from '../logic/store';
import { useT, type TKey } from '../logic/i18n';

// ---------- formatting (always against the demo clock) ----------
export const fmtTime = (ts?: number | null) =>
  ts == null ? '—' : new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
export const fmtDate = (ts?: number | null) =>
  ts == null ? '—' : new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const fmtDateTime = (ts?: number | null) => (ts == null ? '—' : `${fmtDate(ts)}, ${fmtTime(ts)}`);
export function fmtDur(min: number | null | undefined) {
  if (min == null || !Number.isFinite(min)) return '—';
  const m = Math.round(Math.abs(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
  return `${Math.round(h / 24)} days`;
}
export function fmtAgo(ts: number | null | undefined, now: number) {
  if (ts == null) return '—';
  const d = (now - ts) / E.MIN;
  if (d < -1) return `in ${fmtDur(-d)}`;
  if (d < 1) return 'just now';
  if (d < 60 * 20) return `${fmtDur(d)} ago`;
  return fmtDateTime(ts);
}
export function sameDay(a: number, b: number) {
  const x = new Date(a), y = new Date(b);
  return x.toDateString() === y.toDateString();
}

// ---------- hooks ----------
export function useNow() {
  const s = useAppState();
  const [, setN] = useState(0);
  useEffect(() => { const i = setInterval(() => setN((n) => n + 1), 15_000); return () => clearInterval(i); }, []);
  return E.nowOf(s);
}

// ---------- navigation (per-role tabs + stack of detail screens) ----------
export type Route = { kind: string; id?: string; [k: string]: unknown };
interface NavApi { tab: string; setTab: (t: string) => void; stack: Route[]; push: (r: Route) => void; pop: () => void; replace: (r: Route) => void; popTo: (n: number) => void }
export const NavCtx = createContext<NavApi>(null!);
export const useNav = () => useContext(NavCtx);

// ---------- toasts ----------
type ToastT = { id: number; msg: string; kind: 'ok' | 'error' };
const ToastCtx = createContext<(msg: string, kind?: 'ok' | 'error') => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastHost({ children }: { children: React.ReactNode }) {
  const [t, setT] = useState<ToastT | null>(null);
  const timer = useRef<number>();
  const show = (msg: string, kind: 'ok' | 'error' = 'ok') => {
    window.clearTimeout(timer.current);
    setT({ id: Date.now(), msg, kind });
    timer.current = window.setTimeout(() => setT(null), kind === 'error' ? 4500 : 2600);
  };
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {t && (
        <div className={`toast ${t.kind === 'error' ? 'error' : ''}`} role="status" aria-live="polite" key={t.id}>
          {t.kind === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <span className="grow">{t.msg}</span>
        </div>
      )}
    </ToastCtx.Provider>
  );
}

/** Run an engine action for the signed-in user and show feedback. */
export function useAction() {
  const toast = useToast();
  const me = useMe();
  return (fn: (s: State, me: NonNullable<ReturnType<typeof useMe>>) => unknown, okMsg?: string): Result => {
    if (!me) return { ok: false, error: 'Not signed in' };
    const res = run((s) => {
      const u = E.getUser(s, me.id)!;
      const out = fn(s, u);
      return out as string | null;
    });
    if (!res.ok) toast(res.error, 'error');
    else if (okMsg) toast(okMsg);
    return res;
  };
}

// ---------- structure ----------
export function AppBar({ title, sub, back, right, brand }: { title?: React.ReactNode; sub?: React.ReactNode; back?: boolean; right?: React.ReactNode; brand?: boolean }) {
  const nav = useNav();
  const t = useT();
  return (
    <header className="appbar">
      {back && (
        <button className="iconbtn" onClick={nav.pop} aria-label={t('back')}><ArrowLeft size={22} /></button>
      )}
      <div className="grow" style={{ paddingLeft: back ? 0 : 4 }}>
        {brand ? <Wordmark /> : <div className="appbar-title">{title}</div>}
        {sub && <div className="appbar-sub">{sub}</div>}
      </div>
      {right}
    </header>
  );
}

export function BellButton() {
  const s = useAppState();
  const me = useMe();
  const nav = useNav();
  if (!me) return null;
  const unread = E.visibleNotifications(s, me).filter((n) => !n.readBy.includes(me.id)).length;
  return (
    <button className="iconbtn" aria-label={`Notifications, ${unread} unread`} onClick={() => nav.push({ kind: 'notifications' })}>
      <Bell size={22} />
      {unread > 0 && <span className="dot num">{unread > 99 ? '99+' : unread}</span>}
    </button>
  );
}

export function Logo({ size = 26, light }: { size?: number; light?: boolean }) {
  const c1 = light ? '#ffffff' : '#123D30';
  const c2 = '#A6BE8A';
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M5 20c4-7 9-7 12-2s8 5 11-2" fill="none" stroke={c2} strokeWidth="3" strokeLinecap="round" />
      <path d="M5 13c4-7 9-7 12-2s8 5 11-2" fill="none" stroke={c1} strokeWidth="3" strokeLinecap="round" />
      <circle cx="5" cy="13" r="2.4" fill={c1} />
      <circle cx="28" cy="18" r="2.4" fill={c2} />
    </svg>
  );
}
export function Wordmark({ light, size = 21 }: { light?: boolean; size?: number }) {
  return (
    <span className="wordmark" style={{ color: light ? '#fff' : undefined, fontSize: size }}>
      <Logo size={size + 5} light={light} />pravah
    </span>
  );
}

export function Section({ title, action, children }: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="row between" style={{ marginBottom: 10, minHeight: 32 }}>
        <h2 className="h-section">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ title, body, icon }: { title: string; body?: string; icon?: React.ReactNode }) {
  return (
    <div className="empty card">
      {icon ?? <Inbox size={30} />}
      <div style={{ fontWeight: 600, color: 'var(--text)' }}>{title}</div>
      {body && <div className="small" style={{ marginTop: 4 }}>{body}</div>}
    </div>
  );
}

export function Stat({ value, label, tone, onClick }: { value: React.ReactNode; label: string; tone?: 'alert' | 'warn'; onClick?: () => void }) {
  const inner = (<><div className="v">{value}</div><div className="l">{label}</div></>);
  return onClick ? (
    <button className={`stat tap ${tone ?? ''}`} onClick={onClick}>{inner}</button>
  ) : (
    <div className={`stat ${tone ?? ''}`}>{inner}</div>
  );
}

export function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: string; count?: number }[] }) {
  return (
    <div className="chips" role="tablist">
      {options.map((o) => (
        <button key={o.v} role="tab" aria-selected={value === o.v} className={`chip ${value === o.v ? 'on' : ''}`} onClick={() => onChange(o.v)}>
          {o.label}{o.count != null && <span className="c">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: React.ReactNode }[] }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.v} role="tab" aria-selected={value === o.v} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 className="h-section">{title}</h2>
          <button className="iconbtn" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirm({ title, body, confirm, danger, onConfirm, onClose }: { title: string; body: React.ReactNode; confirm: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <div className="scrim dialog-wrap" onClick={onClose}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2 className="h-section" style={{ marginBottom: 8 }}>{title}</h2>
        <div className="muted" style={{ marginBottom: 18 }}>{body}</div>
        <div className="grid2">
          <button className="btn secondary" onClick={onClose}>Cancel</button>
          <button className={`btn ${danger ? 'danger' : 'primary'}`} onClick={() => { onConfirm(); onClose(); }}>{confirm}</button>
        </div>
      </div>
    </div>
  );
}

export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      {children}
      {hint && !error && <div className="xs muted" style={{ marginTop: 4 }}>{hint}</div>}
      {error && <div className="err-text"><AlertTriangle size={14} />{error}</div>}
    </label>
  );
}

export function FileInput({ value, onChange, label }: { value?: { name: string; dataUrl: string }; onChange: (v?: { name: string; dataUrl: string }) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  return (
    <div>
      <input ref={ref} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        if (f.size > 4_000_000) { setErr('Image is larger than 4 MB. Choose a smaller photo.'); return; }
        // Downscale to keep demo storage small.
        const img = new Image();
        const r = new FileReader();
        r.onload = () => {
          img.onload = () => {
            const k = Math.min(1, 640 / Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
            c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
            setErr('');
            onChange({ name: f.name, dataUrl: c.toDataURL('image/jpeg', 0.7) });
          };
          img.onerror = () => setErr('This file could not be read as an image.');
          img.src = r.result as string;
        };
        r.readAsDataURL(f);
      }} />
      {value ? (
        <div className="row card tight">
          <img src={value.dataUrl} alt="Attached evidence" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8 }} />
          <div className="grow small">{value.name}</div>
          <button className="btn ghost sm" onClick={() => onChange(undefined)}>Remove</button>
        </div>
      ) : (
        <button type="button" className="btn secondary full" onClick={() => ref.current?.click()}>{label}</button>
      )}
      {err && <div className="err-text">{err}</div>}
    </div>
  );
}

// ---------- domain atoms ----------
const STATUS_KEY: Record<BinStatus, TKey> = { low: 'low', medium: 'medium', high: 'high', critical: 'critical', unknown: 'unknown' };
export function StatusPill({ status, fill, reason }: { status: BinStatus; fill?: number; reason?: string | null }) {
  const t = useT();
  const icon = status === 'unknown' ? <WifiOff size={13} /> : status === 'critical' ? <AlertTriangle size={13} /> : status === 'high' ? <AlertTriangle size={13} /> : <CircleDashed size={13} />;
  return (
    <span className={`pill s-${status}`}>
      {icon}
      {status === 'unknown' ? reason ?? t('unknown') : t(STATUS_KEY[status])}
      {fill != null && status !== 'unknown' && <span className="num">· {fill}%</span>}
    </span>
  );
}

export function FillBar({ fill, status, height = 8 }: { fill: number; status: BinStatus; height?: number }) {
  return (
    <div className={`fillbar ${status === 'unknown' ? 'unknown' : ''}`} style={{ height }} role="img" aria-label={status === 'unknown' ? 'Fill level unknown' : `Estimated fill ${fill}%`}>
      {status !== 'unknown' && <i className={`fill-${status}`} style={{ width: `${fill}%` }} />}
    </div>
  );
}

export function useBinView(b: Bin) {
  const s = useAppState();
  const now = useNow();
  const status = E.binStatus(s, b, now);
  return { status, reason: E.unknownReason(s, b, now), valid: status !== 'unknown' };
}

export function BinRow({ b, onClick, right }: { b: Bin; onClick?: () => void; right?: React.ReactNode }) {
  const { status, reason } = useBinView(b);
  const s = useAppState();
  const now = useNow();
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className="li" onClick={onClick}>
      <div className="grow">
        <div className="row between" style={{ gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{b.label}</div>
            <div className="xs muted mono">{b.id}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="num" style={{ fontWeight: 700, fontSize: 17, color: status === 'unknown' ? 'var(--unknown)' : undefined }}>
              {status === 'unknown' ? '—' : `${b.fill}%`}
            </div>
          </div>
        </div>
        <div style={{ margin: '7px 0 6px' }}><FillBar fill={b.fill} status={status} /></div>
        <div className="row between">
          <StatusPill status={status} reason={reason} />
          <span className="xs muted">{status === 'unknown' && b.lastReadingAt ? `last ${b.fill}% · ${fmtAgo(b.lastReadingAt, now)}` : b.awaitingReadingSince ? 'Awaiting new reading' : `Read ${fmtAgo(b.lastReadingAt, E.nowOf(s))}`}</span>
        </div>
      </div>
      {right ?? (onClick && <ChevronRight size={18} className="muted" />)}
    </Tag>
  );
}

const PRIO_CLASS: Record<Priority, string> = { normal: 's-neutral', high: 's-high', urgent: 's-critical' };
export function PriorityPill({ p }: { p: Priority }) {
  const t = useT();
  return <span className={`pill ${PRIO_CLASS[p]}`}>{p === 'urgent' && <AlertTriangle size={13} />}{t(`pr_${p}` as TKey)}</span>;
}
const STATE_CLASS: Record<TaskState, string> = {
  new: 's-info', assigned: 's-neutral', acknowledged: 's-brand', in_progress: 's-brand', completed: 's-low', partial: 's-high', blocked: 's-critical', cancelled: 's-neutral',
};
export function StatePill({ st }: { st: TaskState }) {
  const t = useT();
  return <span className={`pill ${STATE_CLASS[st]}`}>{st === 'completed' && <CheckCircle2 size={13} />}{t(`st_${st}` as TKey)}</span>;
}
export function SourceTag({ src }: { src: TaskSource }) {
  const t = useT();
  return <span className="pill s-neutral" style={{ background: 'transparent', border: '1px solid var(--border)' }}>{t(`src_${src}` as TKey)}</span>;
}
export function OverduePills({ task }: { task: Task }) {
  const s = useAppState();
  const now = useNow();
  const t = useT();
  return (
    <>
      {E.isOverdue(s, task, now) && <span className="pill s-critical"><Clock size={13} />{t('overdue')}</span>}
      {!E.isOverdue(s, task, now) && E.isAckOverdue(s, task, now) && <span className="pill s-high"><Clock size={13} />{t('ackOverdue')}</span>}
    </>
  );
}

export function TaskCard({ task, onClick, showWorker }: { task: Task; onClick: () => void; showWorker?: boolean }) {
  const s = useAppState();
  const now = useNow();
  const t = useT();
  const c = E.getCluster(s, task.clusterId);
  const upcoming = E.isUpcoming(s, task, now);
  const remaining = (E.deadline(s, task) - now) / E.MIN;
  return (
    <button className="card tap" onClick={onClick} style={{ borderLeft: task.priority === 'urgent' && E.isActive(task) ? '4px solid var(--critical)' : undefined }}>
      <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
        <PriorityPill p={task.priority} />
        <StatePill st={task.state} />
        <OverduePills task={task} />
      </div>
      <div className="h-card">{c?.name}</div>
      <div className="small muted" style={{ marginTop: 2 }}>
        {task.binIds.length === 1 ? `${E.getBin(s, task.binIds[0])?.label} · ${task.binIds[0]}` : `${task.binIds.length} ${t('bins')}`}
      </div>
      <div className="small" style={{ marginTop: 6, lineHeight: 1.35 }}>{task.reason}</div>
      <div className="row between wrap" style={{ marginTop: 10, gap: 6 }}>
        <SourceTag src={task.source} />
        <span className="xs muted num">
          {task.id} · {upcoming ? `Scheduled ${fmtDateTime(task.scheduledFor)}` : E.isActive(task) ? (remaining >= 0 ? `${fmtDur(remaining)} to target` : `${fmtDur(-remaining)} past target`) : `${t(`st_${task.state}` as TKey)} ${fmtAgo(task.completedAt ?? task.cancelledAt, now)}`}
        </span>
      </div>
      {showWorker && (
        <div className="xs muted" style={{ marginTop: 6 }}>{task.workerId ? `Assigned: ${E.userName(s, task.workerId)}` : 'Not yet assigned'}</div>
      )}
    </button>
  );
}

export function Banner({ tone = 'info', children, icon }: { tone?: 'info' | 'warn' | 'critical' | 'ok'; children: React.ReactNode; icon?: React.ReactNode }) {
  const cls = tone === 'info' ? 's-info' : tone === 'warn' ? 's-high' : tone === 'critical' ? 's-critical' : 's-low';
  return <div className={`banner ${cls}`} role={tone === 'critical' ? 'alert' : undefined}>{icon ?? <Info size={17} />}<div>{children}</div></div>;
}

export function KV({ rows }: { rows: [React.ReactNode, React.ReactNode][] }) {
  return <div>{rows.map(([k, v], i) => <div className="kv" key={i}><span>{k}</span><span>{v}</span></div>)}</div>;
}

// ---------- charts (derived from shared data only) ----------
export function LineChart({ points, high, critical, height = 150 }: { points: { t: number; v: number; seed?: boolean }[]; high: number; critical: number; height?: number }) {
  if (points.length < 2) return <div className="empty small">Not enough readings in this period.</div>;
  const W = 340, H = height, pl = 30, pr = 8, pt = 8, pb = 22;
  const t0 = points[0].t, t1 = points[points.length - 1].t;
  const x = (t: number) => pl + ((t - t0) / Math.max(1, t1 - t0)) * (W - pl - pr);
  const y = (v: number) => pt + (1 - v / 100) * (H - pt - pb);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const live = points.filter((p) => !p.seed);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Estimated fill level over time">
      {[0, 50, 100].map((v) => (
        <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="#edf0ec" /><text className="chart-label" x={pl - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>
      ))}
      <line x1={pl} x2={W - pr} y1={y(high)} y2={y(high)} stroke="var(--high-raw)" strokeDasharray="4 4" />
      <line x1={pl} x2={W - pr} y1={y(critical)} y2={y(critical)} stroke="var(--critical)" strokeDasharray="4 4" />
      <path d={d} fill="none" stroke="var(--green)" strokeWidth="2" strokeLinejoin="round" />
      {live.map((p, i) => <circle key={i} cx={x(p.t)} cy={y(p.v)} r="3.5" fill="var(--info)" />)}
      <text className="chart-label" x={pl} y={H - 5}>{fmtDate(t0)}</text>
      <text className="chart-label" x={W - pr} y={H - 5} textAnchor="end">{fmtDate(t1)}</text>
    </svg>
  );
}

export function BarChart({ data, height = 140, unit = '', colors = ['var(--green)', 'var(--info)'], keys = ['Seeded history', 'This demo'] }: { data: { label: string; a: number; b?: number }[]; height?: number; unit?: string; colors?: string[]; keys?: string[] }) {
  const total = data.reduce((m, d) => Math.max(m, d.a + (d.b ?? 0)), 0);
  if (!data.length || total === 0) return <div className="empty small">No records in this period.</div>;
  const W = 340, H = height, pl = 26, pb = 22, pt = 14;
  const bw = (W - pl) / data.length;
  const y = (v: number) => (v / total) * (H - pb - pt);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Bar chart">
        <line x1={pl} x2={W} y1={H - pb} y2={H - pb} stroke="var(--border)" />
        <text className="chart-label" x={pl - 6} y={pt + 4} textAnchor="end">{Math.round(total)}{unit}</text>
        {data.map((d, i) => {
          const x = pl + i * bw + bw * 0.18, w = bw * 0.64;
          const ha = y(d.a), hb = y(d.b ?? 0);
          return (
            <g key={i}>
              <rect x={x} y={H - pb - ha} width={w} height={ha} rx="2" fill={colors[0]}><title>{`${d.label}: ${d.a}${unit}`}</title></rect>
              {hb > 0 && <rect x={x} y={H - pb - ha - hb} width={w} height={hb} rx="2" fill={colors[1]}><title>{`${d.label}: ${d.b}${unit}`}</title></rect>}
              {(data.length <= 8 || i % 2 === 0) && <text className="chart-label" x={x + w / 2} y={H - 6} textAnchor="middle">{d.label}</text>}
            </g>
          );
        })}
      </svg>
      {data.some((d) => d.b != null) && (
        <div className="legend"><span><i style={{ background: colors[0] }} />{keys[0]}</span><span><i style={{ background: colors[1] }} />{keys[1]}</span></div>
      )}
    </div>
  );
}

export function initials(name: string) { return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase(); }

export function SimBanner() {
  return (
    <div className="banner sim-banner"><Info size={17} /><div><b>Simulation mode — no live sensor connection.</b> Readings come from the simulator and seeded demo history.</div></div>
  );
}

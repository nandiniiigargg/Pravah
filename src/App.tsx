import { useEffect, useState } from 'react';
import {
  Activity, Building2, ClipboardList, Cpu, Eye, EyeOff, Gauge, HardHat, Home, Landmark, LayoutDashboard, ListChecks, MapPin, Settings as Cog,
  ShieldCheck, SlidersHorizontal, Signal, Wifi, BatteryFull, TriangleAlert, UserRound, Users as UsersIcon, BarChart3, Map as MapIcon,
} from 'lucide-react';
import type { Lang, Role } from './logic/types';
import * as E from './logic/engine';
import { DEMO_PASSWORD } from './logic/seed';
import { persistence, setSession, getSession, getState, useAppState, useMe, useSession } from './logic/store';
import { LANG_NAMES, useT, type TKey } from './logic/i18n';
import { AppBar, Banner, Field, NavCtx, Seg, ToastHost, Wordmark, useNav, type Route } from './ui/kit';
import {
  BinDetail, ClusterDetail, IssueDetail, IssuesScreen, LocationsScreen, NotificationsScreen, ProfileScreen, ReportIssue, SchematicMap, ServiceHistory, TaskDetail,
} from './screens/shared';
import { Checklist, CleanlinessStep, ReviewStep, WorkerActivity, WorkerTasks, WorkerToday } from './screens/worker';
import { ContractorOverview, ContractorRequests, ContractorTeams } from './screens/contractor';
import { OfficialAreas, OfficialIssues, OfficialOverview, OfficialPerformance, PlanningScreen, RecurringScreen } from './screens/official';
import { ActivityLog, AdminOverview, AdminSettings, Infrastructure, Simulator, Users } from './screens/admin';

type Tab = { id: string; label: TKey; icon: JSX.Element };
const TABS: Record<Role, Tab[]> = {
  worker: [
    { id: 'today', label: 'today', icon: <Home size={22} /> }, { id: 'tasks', label: 'tasks', icon: <ClipboardList size={22} /> },
    { id: 'locations', label: 'locations', icon: <MapPin size={22} /> }, { id: 'activity', label: 'activity', icon: <Activity size={22} /> },
    { id: 'profile', label: 'profile', icon: <UserRound size={22} /> },
  ],
  contractor: [
    { id: 'overview', label: 'overview', icon: <LayoutDashboard size={22} /> }, { id: 'requests', label: 'requests', icon: <ListChecks size={22} /> },
    { id: 'teams', label: 'teams', icon: <UsersIcon size={22} /> }, { id: 'locations', label: 'locations', icon: <MapPin size={22} /> },
    { id: 'profile', label: 'profile', icon: <UserRound size={22} /> },
  ],
  official: [
    { id: 'overview', label: 'overview', icon: <LayoutDashboard size={22} /> }, { id: 'areas', label: 'areas', icon: <MapIcon size={22} /> },
    { id: 'performance', label: 'performance', icon: <BarChart3 size={22} /> }, { id: 'issues', label: 'issues', icon: <TriangleAlert size={22} /> },
    { id: 'profile', label: 'profile', icon: <UserRound size={22} /> },
  ],
  admin: [
    { id: 'overview', label: 'overview', icon: <Gauge size={22} /> }, { id: 'infrastructure', label: 'infrastructure', icon: <Building2 size={22} /> },
    { id: 'simulator', label: 'simulator', icon: <SlidersHorizontal size={22} /> }, { id: 'users', label: 'users', icon: <UsersIcon size={22} /> },
    { id: 'settings', label: 'settings', icon: <Cog size={22} /> },
  ],
};
const NO_NAV = new Set(['checklist', 'cleanliness', 'review', 'report', 'notifications', 'activitylog', 'recurring', 'planning']);

function renderRoute(r: Route) {
  switch (r.kind) {
    case 'task': return <TaskDetail id={r.id!} />;
    case 'bin': return <BinDetail id={r.id!} />;
    case 'cluster': return <ClusterDetail id={r.id!} />;
    case 'issue': return <IssueDetail id={r.id!} />;
    case 'notifications': return <NotificationsScreen />;
    case 'report': return <ReportIssue clusterId={r.clusterId as string | undefined} binId={r.binId as string | undefined} />;
    case 'checklist': return <Checklist id={r.id!} />;
    case 'cleanliness': return <CleanlinessStep id={r.id!} />;
    case 'review': return <ReviewStep id={r.id!} />;
    case 'requests': return <ContractorRequests initial={r.filter as never} />;
    case 'issues': return <IssuesScreen />;
    case 'history': return <ServiceHistory />;
    case 'reports': return <ServiceHistory exportable title="Reports & history" />;
    case 'recurring': return <RecurringScreen />;
    case 'planning': return <PlanningScreen />;
    case 'activitylog': return <ActivityLog />;
    case 'profile': return <ProfileScreen back />;
    case 'map': return <MapRoute />;
    default: return <><AppBar back title="Not found" /><div className="screen screen-pad">This screen does not exist.</div></>;
  }
}

function MapRoute() {
  const s = useAppState();
  const me = useMe()!;
  const nav = useNav();
  return (
    <>
      <AppBar back title="Illustrative map" />
      <div className="screen screen-pad"><SchematicMap clusterIds={E.visibleClusters(s, me).map((c) => c.id)} onBin={(id) => nav.push({ kind: 'bin', id })} onCluster={(id) => nav.push({ kind: 'cluster', id })} /></div>
    </>
  );
}

function tabScreen(role: Role, tab: string) {
  if (role === 'worker') return { today: <WorkerToday />, tasks: <WorkerTasks />, locations: <LocationsScreen mode="bins" />, activity: <WorkerActivity />, profile: <ProfileScreen /> }[tab];
  if (role === 'contractor') return { overview: <ContractorOverview />, requests: <ContractorRequests />, teams: <ContractorTeams />, locations: <LocationsScreen mode="clusters" />, profile: <ProfileScreen /> }[tab];
  if (role === 'official') return { overview: <OfficialOverview />, areas: <OfficialAreas />, performance: <OfficialPerformance />, issues: <OfficialIssues />, profile: <ProfileScreen /> }[tab];
  return { overview: <AdminOverview />, infrastructure: <Infrastructure />, simulator: <Simulator />, users: <Users />, settings: <AdminSettings /> }[tab];
}

let pendingTab: string | null = null;
export function gotoRole(userId: string, tab?: string) {
  pendingTab = tab ?? null;
  if (getSession().userId === userId) {
    if (tab) window.dispatchEvent(new CustomEvent('pravah-tab', { detail: tab }));
    pendingTab = null;
  } else setSession({ userId });
}

function RoleShell({ role }: { role: Role }) {
  const t = useT();
  const s = useAppState();
  const me = useMe()!;
  const tabs = TABS[role];
  const [tab, setTabState] = useState(() => { const p = pendingTab && tabs.some((x) => x.id === pendingTab) ? pendingTab : tabs[0].id; pendingTab = null; return p; });
  const [stack, setStack] = useState<Route[]>([]);
  useEffect(() => {
    const h = (e: Event) => { const d = (e as CustomEvent).detail; if (tabs.some((x) => x.id === d)) { setTabState(d); setStack([]); } };
    window.addEventListener('pravah-tab', h);
    return () => window.removeEventListener('pravah-tab', h);
  }, [tabs]);
  const nav = {
    tab, stack,
    setTab: (x: string) => { setTabState(x); setStack([]); },
    push: (r: Route) => setStack((st) => [...st, r]),
    pop: () => setStack((st) => st.slice(0, -1)),
    replace: (r: Route) => setStack((st) => [...st.slice(0, -1), r]),
    popTo: (n: number) => setStack((st) => st.slice(0, n)),
  };
  const top = stack[stack.length - 1];
  const showNav = !top || !NO_NAV.has(top.kind);
  const badge = (id: string) => {
    if (role === 'worker' && id === 'tasks') return E.visibleTasks(s, me).filter((x) => x.state === 'assigned').length;
    if (role === 'contractor' && id === 'requests') return E.visibleTasks(s, me).filter((x) => x.state === 'new').length;
    if (role === 'official' && id === 'issues') return E.visibleTasks(s, me).filter((x) => E.isOverdue(s, x)).length;
    return 0;
  };
  return (
    <NavCtx.Provider value={nav}>
      <div key={`${tab}-${stack.length}`} className="fade-in" style={{ display: 'contents' }}>
        {top ? renderRoute(top) : tabScreen(role, tab)}
      </div>
      {showNav && (
        <nav className="bottomnav" aria-label="Main navigation">
          {tabs.map((x) => {
            const n = badge(x.id);
            return (
              <button key={x.id} className={tab === x.id ? 'on' : ''} aria-current={tab === x.id ? 'page' : undefined} onClick={() => nav.setTab(x.id)}>
                <span className="navicon">{x.icon}</span>
                <span>{t(x.label)}</span>
                {n > 0 && <span className="badge num" aria-label={`${n} new`}>{n}</span>}
              </button>
            );
          })}
        </nav>
      )}
    </NavCtx.Provider>
  );
}

// ======================= WELCOME + LOGIN =======================
function Welcome({ onNext }: { onNext: () => void }) {
  const t = useT();
  return (
    <div className="screen welcome" style={{ display: 'flex', flexDirection: 'column', padding: 'calc(36px + var(--safe-t)) 28px calc(28px + var(--safe-b))' }}>
      <Wordmark light size={34} />
      <svg viewBox="0 0 320 220" width="100%" style={{ margin: '36px 0 24px' }} aria-hidden="true">
        {[[30, 160], [90, 120], [150, 150], [200, 80], [270, 110], [120, 50], [250, 180]].map(([x, y], i, a) => (
          <g key={i}>
            {i > 0 && <path d={`M${a[i - 1][0]} ${a[i - 1][1]} Q ${(a[i - 1][0] + x) / 2} ${Math.min(a[i - 1][1], y) - 30} ${x} ${y}`} stroke="#A6BE8A" strokeWidth="2" fill="none" strokeDasharray="5 6" opacity="0.8" />}
          </g>
        ))}
        <path d="M10 200 C 80 170, 140 210, 210 180 S 300 150, 315 160" stroke="#24634D" strokeWidth="10" fill="none" strokeLinecap="round" />
        <path d="M10 200 C 80 170, 140 210, 210 180 S 300 150, 315 160" stroke="#A6BE8A" strokeWidth="2" fill="none" strokeLinecap="round" />
        {[[30, 160], [90, 120], [150, 150], [200, 80], [270, 110], [120, 50], [250, 180]].map(([x, y], i) => (
          <g key={i}><circle cx={x} cy={y} r="13" fill="#123D30" stroke="#A6BE8A" strokeWidth="2" /><circle cx={x} cy={y} r="4" fill={i === 3 ? '#C67C38' : '#E0E9DA'} /></g>
        ))}
      </svg>
      <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.2, letterSpacing: '-0.02em' }}>{t('subtitle')}</div>
      <div style={{ color: '#A6BE8A', fontWeight: 600, marginTop: 10, fontSize: 17 }}>{t('tagline')}</div>
      <div style={{ flex: 1 }} />
      <div className="small" style={{ color: '#c9d8cc', marginBottom: 16 }}>Academic design prototype for Khar and Santacruz East, Mumbai. Not an official BMC application.</div>
      <button className="btn full" style={{ background: '#A6BE8A', color: '#123D30' }} onClick={onNext}>{t('getStarted')}</button>
    </div>
  );
}

const DEMO: { id: string; role: Role; icon: JSX.Element; key: TKey; d: string }[] = [
  { id: 'worker@pravah.demo', role: 'worker', icon: <HardHat size={20} />, key: 'roleWorker', d: 'Ramesh Patil · Khar Team A' },
  { id: 'contractor@pravah.demo', role: 'contractor', icon: <ClipboardList size={20} />, key: 'roleContractor', d: 'Prakash Shetty · Greenline (Khar)' },
  { id: 'official@pravah.demo', role: 'official', icon: <Landmark size={20} />, key: 'roleOfficial', d: 'Anjali Deshmukh · Khar & Santacruz East' },
  { id: 'admin@pravah.demo', role: 'admin', icon: <Cpu size={20} />, key: 'roleAdmin', d: 'Configuration & simulator' },
];

function Login() {
  const t = useT();
  const se = useSession();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<{ id?: string; pw?: string; form?: string }>({});
  const submit = () => {
    const e: typeof err = {};
    if (!id.trim()) e.id = 'Enter your user ID or work email.';
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(id.trim())) e.id = 'Enter a valid email-style user ID.';
    if (!pw) e.pw = 'Enter your password.';
    if (!e.id && !e.pw) {
      const u = E.getUser(getState(), id.trim().toLowerCase());
      if (!u || pw !== DEMO_PASSWORD) e.form = 'User ID or password is incorrect.';
      else if (!u.active) e.form = 'This account is inactive. Contact the administrator.';
      else { setSession({ userId: u.id }); return; }
    }
    setErr(e);
  };
  return (
    <div className="screen screen-pad no-nav stack-lg" style={{ paddingTop: 'calc(20px + var(--safe-t))' }}>
      <div className="row between"><Wordmark size={24} /><span className="demo-label"><ShieldCheck size={13} />Prototype · demo mode</span></div>
      <div>
        <h1 className="h-screen">{t('signIn')}</h1>
        <div className="muted" style={{ marginTop: 4 }}>{t('subtitle')}</div>
      </div>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
        <Field label={t('userId')} error={err.id}>
          <input className={`input ${err.id ? 'err' : ''}`} type="email" autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} placeholder="name@pravah.demo" />
        </Field>
        <Field label={t('password')} error={err.pw}>
          <div style={{ position: 'relative' }}>
            <input className={`input ${err.pw ? 'err' : ''}`} type={show ? 'text' : 'password'} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} style={{ paddingRight: 56 }} />
            <button type="button" className="iconbtn" style={{ position: 'absolute', right: 2, top: 2 }} aria-label={show ? t('hide') : t('show')} onClick={() => setShow(!show)}>{show ? <EyeOff size={19} /> : <Eye size={19} />}</button>
          </div>
        </Field>
        {err.form && <Banner tone="critical">{err.form}</Banner>}
        <button className="btn primary full" type="submit">{t('signIn')}</button>
        <div className="xs muted">Demo password for all fictional accounts: <span className="mono">{DEMO_PASSWORD}</span>. Local demonstration identities only — not real municipal accounts.</div>
      </form>
      <section>
        <h2 className="h-section" style={{ marginBottom: 10 }}>{t('exploreDemo')}</h2>
        <div className="list">
          {DEMO.map((d) => (
            <button key={d.id} className="li" onClick={() => setSession({ userId: d.id })}>
              <div className="iconbox s-brand">{d.icon}</div>
              <div className="grow"><div style={{ fontWeight: 650 }}>{t(d.key)}</div><div className="xs muted">{d.d}</div></div>
              <span className="xs muted mono">{d.id.split('@')[0]}</span>
            </button>
          ))}
        </div>
      </section>
      <Seg value={se.lang} onChange={(l: Lang) => setSession({ lang: l })} options={(['en', 'hi', 'mr'] as Lang[]).map((l) => ({ v: l, label: LANG_NAMES[l] }))} />
      {!persistence.available && <Banner tone="warn">This preview cannot use browser storage. The demo works, but data resets when the page is refreshed or closed.</Banner>}
    </div>
  );
}

// ======================= DESKTOP DEMO GUIDE =======================
const STEPS: { n: string; title: string; user: string; tab?: string; hint: string }[] = [
  { n: '01', title: 'Normal conditions', user: 'admin@pravah.demo', tab: 'simulator', hint: 'Simulator → Khar Cluster 01. Six ordinary readings, no demand request. (Preset A resets it.)' },
  { n: '02', title: 'Waste accumulates', user: 'admin@pravah.demo', tab: 'simulator', hint: 'Apply preset B (92, 85, 88, 82, 45, 30). Four bins reach 80% → one cluster request.' },
  { n: '03', title: 'Contractor assigns', user: 'contractor@pravah.demo', tab: 'overview', hint: 'The new request appears under Priority actions. Review the reason and assign Ramesh Patil.' },
  { n: '04', title: 'Worker collects', user: 'worker@pravah.demo', tab: 'today', hint: 'Open the task → Acknowledge → Start → record every bin → surrounding area → Confirm.' },
  { n: '05', title: 'Contractor reviews', user: 'contractor@pravah.demo', tab: 'requests', hint: 'Completed filter → open the task: outcomes, times, follow-up decision.' },
  { n: '06', title: 'Post-collection readings', user: 'admin@pravah.demo', tab: 'simulator', hint: 'Preset F lowers readings for the collected bins. Bin and cluster status update.' },
  { n: '07', title: 'Municipal review', user: 'official@pravah.demo', tab: 'overview', hint: 'Reports & history, contractor response and the cluster timeline show the completed event.' },
  { n: '08', title: 'Critical exception', user: 'admin@pravah.demo', tab: 'simulator', hint: 'Set one bin to 97% (preset C). An urgent request is created — or an active one escalated — without waiting for four bins.' },
];
function Guide() {
  const se = useSession();
  return (
    <aside className="guide">
      <div className="card stack">
        <div><div className="h-card">Jury demonstration</div><div className="xs muted">Shortcuts switch the demo account. All data is shared and kept.</div></div>
        {STEPS.map((st) => {
          const here = se.userId === st.user;
          return (
            <button key={st.n} className="card tap tight" style={{ borderColor: here ? 'var(--leaf)' : undefined }} onClick={() => gotoRole(st.user, st.tab)}>
              <div className="row"><span className="pill s-brand num">{st.n}</span><b className="small">{st.title}</b></div>
              <div className="xs muted" style={{ marginTop: 6 }}>{st.hint}</div>
              <div className="xs" style={{ marginTop: 4, color: 'var(--green)', fontWeight: 600 }}>{E.getUser(getState(), st.user)?.name} · {st.tab}</div>
            </button>
          );
        })}
        <div className="xs muted">Single-device demo with shared local state. Readings are simulated; no live sensors or backend.</div>
      </div>
    </aside>
  );
}

/** Decorative phone status bar, shown only in the desktop device mockup. Time follows the demo clock. */
function StatusBar({ light }: { light?: boolean }) {
  const s = useAppState();
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 20_000); return () => clearInterval(i); }, []);
  const time = new Date(E.nowOf(s)).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: false });
  return (
    <>
      <div className={`statusbar ${light ? 'light' : ''}`} aria-hidden="true">
        <span>{time}</span>
        <span className="icons">
          <Signal size={16} strokeWidth={2.6} /><Wifi size={16} strokeWidth={2.6} /><BatteryFull size={22} strokeWidth={2} />
        </span>
      </div>
      <div className="island" aria-hidden="true" />
    </>
  );
}

export default function App() {
  const se = useSession();
  const me = useMe();
  const [stage, setStage] = useState<'welcome' | 'login'>(() => (se.userId ? 'login' : 'welcome'));
  const signedIn = me && me.active;
  useEffect(() => { if (se.userId && me && !me.active) setSession({ userId: null }); }, [se.userId, me]);
  useEffect(() => { document.documentElement.lang = se.lang; }, [se.lang]);
  return (
    <div className="stage">
      <div className="device">
        <main className="phone">
          <StatusBar light={!signedIn && stage === 'welcome'} />
          <ToastHost>
            {signedIn ? <RoleShell key={me.id} role={me.role} /> : stage === 'welcome' ? <Welcome onNext={() => setStage('login')} /> : <Login />}
          </ToastHost>
          <div className={`home-ind ${!signedIn && stage === 'welcome' ? 'light' : ''}`} aria-hidden="true" />
        </main>
      </div>
      <Guide />
    </div>
  );
}

// Central store: one shared State for all four roles, persisted to localStorage when available.
import { useSyncExternalStore } from 'react';
import type { Lang, State, User } from './types';
import { createSeed, STATE_VERSION } from './seed';
import { getUser, nowOf, tick } from './engine';

const KEY = 'pravah-demo-state';
const SESSION_KEY = 'pravah-demo-session';

export interface Session { userId: string | null; lang: Lang }

function storageOk(): boolean {
  try {
    const k = '__pravah_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export const persistence = { available: storageOk(), lastError: '' };

function load(): State {
  if (persistence.available) {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw) as State;
        if (s.version === STATE_VERSION) return s;
      }
    } catch { /* fall through to seed */ }
  }
  return createSeed();
}

function loadSession(): Session {
  try {
    const raw = persistence.available ? localStorage.getItem(SESSION_KEY) : null;
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { userId: null, lang: 'en' };
}

let state: State = load();
let session: Session = loadSession();
tick(state);
const listeners = new Set<() => void>();

function save() {
  if (!persistence.available) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    persistence.lastError = '';
  } catch (e) {
    persistence.lastError = 'Could not save demo data in this browser (storage full or blocked). Data stays until you close this page.';
  }
}
function emit() { save(); listeners.forEach((l) => l()); }
save();

export type Result = { ok: true; value?: unknown } | { ok: false; error: string };

/**
 * Run a mutation on a copy of the shared state. A string return means a validation/permission error
 * and nothing is committed; anything else commits, runs timing checks and notifies every view.
 */
export function run<T>(fn: (draft: State) => T | string | null): Result {
  const draft = structuredClone(state);
  const out = fn(draft);
  if (typeof out === 'string') return { ok: false, error: out };
  tick(draft);
  state = draft;
  emit();
  return { ok: true, value: out ?? undefined };
}

export function runTick() {
  const draft = structuredClone(state);
  if (tick(draft)) { state = draft; emit(); }
}

export function resetDemo() {
  state = createSeed();
  tick(state);
  emit();
}

export function setSession(p: Partial<Session>) {
  session = { ...session, ...p };
  emit();
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export const getState = () => state;
export const getSession = () => session;
export const useAppState = () => useSyncExternalStore(subscribe, () => state);
export const useSession = () => useSyncExternalStore(subscribe, () => session);
export function useMe(): User | undefined {
  const s = useAppState();
  const se = useSession();
  return se.userId ? getUser(s, se.userId) : undefined;
}
export const demoNow = () => nowOf(state);

// Keep timing rules (overdue, heartbeat, safeguard) running while the app is open.
if (typeof window !== 'undefined') {
  setInterval(runTick, 15_000);
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue) {
      try { state = JSON.parse(e.newValue); listeners.forEach((l) => l()); } catch { /* ignore */ }
    }
  });
}

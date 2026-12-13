import { createContext, useContext, useEffect, useState } from 'react';
import type { Entry, Profile } from './lib';

export interface AppCtx {
  profiles: Profile[]; settings: Record<string, string>; version: number;
  bump: () => void; toast: (m: string, k?: 'ok' | 'err') => void;
  openForm: (e?: Partial<Entry> | null) => void; reloadMeta: () => void; logout: () => void;
}
export const Ctx = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(Ctx);

export interface State<T> { data: T | null; error: string | null; loading: boolean }
/** Refetches whenever deps change or any change is saved anywhere (version bump) — stats never go stale. */
export function useData<T>(fn: () => Promise<T>, deps: unknown[]): State<T> {
  const { version } = useApp();
  const [s, set] = useState<State<T>>({ data: null, error: null, loading: true });
  useEffect(() => {
    let live = true;
    set((p) => ({ ...p, loading: true, error: null }));
    fn().then((d) => live && set({ data: d, error: null, loading: false }))
      .catch((e) => live && set({ data: null, error: e.message, loading: false }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...deps]);
  return s;
}

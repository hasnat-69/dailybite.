import { useCallback, useEffect, useState } from 'react';
import { BarChart3, CalendarDays, History as HistoryIcon, LayoutDashboard, Loader2, Plus, Settings, UtensilsCrossed } from 'lucide-react';
import { call } from './api';
import { Ctx, useApp } from './ctx';
import { EntryForm } from './EntryForm';
import { Dashboard } from './Dashboard';
import { Tracker } from './Tracker';
import { Monthly, Yearly } from './Reports';
import { History } from './History';
import { SettingsPage } from './Settings';
import { MEALS, go, nowTime, todayStr, useRoute, type Entry, type Profile } from './lib';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'tracker', label: 'Daily Tracker', icon: UtensilsCrossed },
  { id: 'monthly', label: 'Monthly Report', icon: CalendarDays },
  { id: 'yearly', label: 'Yearly Report', icon: BarChart3 },
  { id: 'history', label: 'Food History', icon: HistoryIcon }
];

function Login({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState(''), [err, setErr] = useState(''), [b, setB] = useState(false);
  async function submit() {
    if (b || !pw) return;
    setB(true); setErr('');
    try {
      const r = await fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.authed) onDone(); else setErr(j.error || 'Could not sign in.');
    } catch { setErr('No connection.'); } finally { setB(false); }
  }
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="card w-full max-w-sm space-y-4 p-6">
        <div><h1 className="text-2xl font-semibold">DailyBite</h1><p className="muted text-sm">Track what you eat. Understand your habits. Improve together.</p></div>
        <input className="input" type="password" autoFocus placeholder="Shared password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        {err && <p className="text-sm text-unhealthy">{err}</p>}
        <button className="btn btn-primary w-full" disabled={b} onClick={submit}>{b && <Loader2 size={16} className="animate-spin" />}Sign in</button>
      </div>
    </div>
  );
}

function Shell({ onLogout }: { onLogout: () => void }) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loadErr, setLoadErr] = useState('');
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState<{ initial: Partial<Entry> | null } | null>(null);
  const [toasts, setToasts] = useState<{ id: number; m: string; k: string }[]>([]);
  const { page, arg } = useRoute();

  const loadMeta = useCallback(async (retry = true): Promise<void> => {
    try {
      const [p, s] = await Promise.all([call<{ profiles: Profile[] }>('getProfiles'), call<{ settings: Record<string, string> }>('getSettings')]);
      setProfiles(p.profiles); setSettings(s.settings); setLoadErr('');
    } catch (e: any) {
      if (e.code === 'NOT_INITIALIZED' && retry) { try { await call('initialize'); return loadMeta(false); } catch (e2: any) { setLoadErr(e2.message); return; } }
      setLoadErr(e.message);
    }
  }, []);
  useEffect(() => { loadMeta(); }, [loadMeta]);

  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const toast = useCallback((m: string, k: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, m, k }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  useEffect(() => { // theme
    const t = settings.theme || 'system';
    const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  }, [settings.theme]);

  useEffect(() => { // reminders: only while the app is open
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !profiles.length) return;
    const sent = new Set<string>();
    const id = setInterval(() => {
      const t = nowTime(), day = todayStr();
      profiles.forEach((p) => {
        let r: any; try { r = JSON.parse(settings['reminders_' + p.person_id] || '{}'); } catch { return; }
        if (!r.enabled) return;
        MEALS.forEach((meal) => {
          const k = `${day}|${p.person_id}|${meal}`;
          if (r[meal] === t && !sent.has(k)) { sent.add(k); try { new Notification('DailyBite', { body: `${p.person_name}: time to log ${meal.toLowerCase()}` }); } catch { /* unsupported */ } }
        });
      });
    }, 20000);
    return () => clearInterval(id);
  }, [settings, profiles]);

  const logout = useCallback(async () => { await fetch('/api/session', { method: 'DELETE' }); onLogout(); }, [onLogout]);
  const ctx = { profiles, settings, version, bump, toast, openForm: (e?: Partial<Entry> | null) => setForm({ initial: e ?? null }), reloadMeta: () => { loadMeta(); bump(); }, logout };

  if (loadErr) return (
    <div className="grid min-h-screen place-items-center p-6"><div className="card max-w-md space-y-3"><h1 className="text-lg font-semibold">Can't reach your Google Sheet</h1><p className="text-sm text-unhealthy">{loadErr}</p><p className="muted text-sm">Check GAS_URL and GAS_SECRET in Vercel, and that the Apps Script web app is deployed with access set to "Anyone".</p><button className="btn btn-primary" onClick={() => loadMeta()}>Try again</button></div></div>
  );
  if (!profiles.length) return <div className="grid min-h-screen place-items-center"><Loader2 className="animate-spin text-healthy" /></div>;

  const Page = page === 'tracker' ? <Tracker /> : page === 'monthly' ? <Monthly arg={arg} /> : page === 'yearly' ? <Yearly /> : page === 'history' ? <History /> : page === 'settings' ? <SettingsPage /> : <Dashboard />;
  return (
    <Ctx.Provider value={ctx}>
      <div className="min-h-screen md:flex">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-1 border-r border-black/5 p-4 dark:border-white/10 md:flex">
          <div className="mb-4 px-3"><p className="text-xl font-semibold">{settings.app_name || 'DailyBite'}</p><p className="muted text-xs">{profiles.map((p) => p.person_name).join(' & ')}</p></div>
          {NAV.map((n) => <NavLink key={n.id} {...n} active={page === n.id || (page === '' && n.id === 'dashboard')} />)}
          <div className="mt-auto space-y-2"><button className="btn btn-primary w-full" onClick={() => ctx.openForm(null)}><Plus size={16} />Quick add</button><NavLink id="settings" label="Settings" icon={Settings} active={page === 'settings'} /></div>
        </aside>
        <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-28 md:p-8">
          <div className="mb-2 flex justify-end md:hidden"><button className="btn !p-2" aria-label="Settings" onClick={() => go('settings')}><Settings size={18} /></button></div>
          {Page}
        </main>
        <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-black/5 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-white/10 dark:bg-[#18201B]/95 md:hidden">
          {NAV.map((n) => (
            <button key={n.id} onClick={() => go(n.id)} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] ${page === n.id ? 'font-semibold text-healthy' : 'muted'}`}><n.icon size={20} />{n.label.split(' ').pop()}</button>
          ))}
        </nav>
        <button onClick={() => ctx.openForm(null)} aria-label="Quick add" className="fixed bottom-20 right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-healthy text-white shadow-lg active:scale-95 md:hidden"><Plus /></button>
        {form && <EntryForm initial={form.initial} onClose={() => setForm(null)} />}
        <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4">
          {toasts.map((t) => <div key={t.id} className={`rounded-xl px-4 py-2 text-sm font-medium text-white shadow-lg ${t.k === 'err' ? 'bg-unhealthy' : 'bg-healthy'}`}>{t.m}</div>)}
        </div>
      </div>
    </Ctx.Provider>
  );
}

function NavLink({ id, label, icon: Icon, active }: { id: string; label: string; icon: typeof Plus; active: boolean }) {
  useApp();
  return <button onClick={() => go(id)} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? 'bg-healthy-soft text-healthy dark:bg-healthy/20' : 'hover:bg-black/5 dark:hover:bg-white/10'}`}><Icon size={18} />{label}</button>;
}

export default function App() {
  const [auth, setAuth] = useState<boolean | null>(null);
  useEffect(() => {
    fetch('/api/session').then((r) => r.json()).then((j) => setAuth(!!j.authed)).catch(() => setAuth(false));
    const f = () => setAuth(false);
    addEventListener('dailybite:unauth', f);
    return () => removeEventListener('dailybite:unauth', f);
  }, []);
  if (auth === null) return <div className="grid min-h-screen place-items-center"><Loader2 className="animate-spin text-healthy" /></div>;
  return auth ? <Shell onLogout={() => setAuth(false)} /> : <Login onDone={() => setAuth(true)} />;
}

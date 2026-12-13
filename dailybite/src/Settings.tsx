import { useState } from 'react';
import { Bell, Download, LogOut, Pencil, Plus, Trash2 } from 'lucide-react';
import { call } from './api';
import { useApp, useData } from './ctx';
import { Async, Avatar, Title } from './ui';
import { MEALS, type Fav, type Person, type Profile } from './lib';

function ProfileEditor({ p }: { p: Profile }) {
  const { toast, reloadMeta } = useApp();
  const [name, setName] = useState(p.person_name), [url, setUrl] = useState(p.avatar_url), [b, setB] = useState(false);
  async function save() {
    setB(true);
    try { await call('updateProfile', { person_id: p.person_id, person_name: name, avatar_url: url }); toast('Profile saved'); reloadMeta(); }
    catch (e: any) { toast(e.message, 'err'); } finally { setB(false); }
  }
  return (
    <div className="flex items-end gap-3">
      <Avatar name={name || '?'} url={url} />
      <div className="grid flex-1 gap-2 sm:grid-cols-2">
        <div><label className="label">Name</label><input className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><label className="label">Avatar link (https, optional)</label><input className="input" value={url} onChange={(e) => setUrl(e.target.value)} /></div>
      </div>
      <button className="btn btn-primary" disabled={b} onClick={save}>Save</button>
    </div>
  );
}

function FavRow({ f }: { f: Fav }) {
  const { toast, bump } = useApp();
  const [edit, setEdit] = useState(false), [name, setName] = useState(f.food_name), [cat, setCat] = useState(f.default_category), [meal, setMeal] = useState(f.default_meal_type);
  async function save() {
    try { await call('updateFavorite', { favorite_id: f.favorite_id, food_name: name, default_category: cat, default_meal_type: meal }); toast('Favorite updated'); setEdit(false); bump(); }
    catch (e: any) { toast(e.message, 'err'); }
  }
  async function del() {
    if (!confirm(`Remove "${f.food_name}" from favorites?`)) return;
    try { await call('deleteFavorite', { favorite_id: f.favorite_id }); toast('Favorite removed'); bump(); } catch (e: any) { toast(e.message, 'err'); }
  }
  if (edit) return (
    <li className="flex flex-wrap gap-2 py-2">
      <input className="input !w-40" value={name} onChange={(e) => setName(e.target.value)} />
      <select className="input !w-32" value={cat} onChange={(e) => setCat(e.target.value as Fav['default_category'])}><option>Healthy</option><option>Unhealthy</option></select>
      <select className="input !w-40" value={meal} onChange={(e) => setMeal(e.target.value)}>{MEALS.map((m) => <option key={m}>{m}</option>)}</select>
      <button className="btn btn-primary" onClick={save}>Save</button><button className="btn" onClick={() => setEdit(false)}>Cancel</button>
    </li>
  );
  return (
    <li className="flex items-center gap-2 py-2 text-sm">
      <i className={`h-2.5 w-2.5 rounded-full ${f.default_category === 'Healthy' ? 'bg-healthy' : 'bg-unhealthy'}`} /><span className="flex-1">{f.food_name} <span className="muted">· {f.default_meal_type}</span></span>
      <button className="btn !p-2" aria-label="Edit" onClick={() => setEdit(true)}><Pencil size={15} /></button>
      <button className="btn btn-danger !p-2" aria-label="Remove" onClick={del}><Trash2 size={15} /></button>
    </li>
  );
}

function Favorites() {
  const { profiles, toast, bump } = useApp();
  const favs = useData(() => call<{ favorites: Fav[] }>('getFavorites'), []);
  const [n, setN] = useState({ person_id: 'person1' as Person, food_name: '', default_category: 'Healthy', default_meal_type: 'Other' });
  async function add() {
    if (!n.food_name.trim()) return;
    try { await call('addFavorite', n); toast('Favorite added'); setN({ ...n, food_name: '' }); bump(); } catch (e: any) { toast(e.message, 'err'); }
  }
  return (
    <section className="card">
      <h2 className="mb-3 font-semibold">Favorite foods</h2>
      <div className="mb-3 flex flex-wrap gap-2">
        <select className="input !w-32" value={n.person_id} onChange={(e) => setN({ ...n, person_id: e.target.value as Person })}>{profiles.map((p) => <option key={p.person_id} value={p.person_id}>{p.person_name}</option>)}</select>
        <input className="input !w-44" placeholder="Food name" value={n.food_name} onChange={(e) => setN({ ...n, food_name: e.target.value })} />
        <select className="input !w-32" value={n.default_category} onChange={(e) => setN({ ...n, default_category: e.target.value })}><option>Healthy</option><option>Unhealthy</option></select>
        <select className="input !w-40" value={n.default_meal_type} onChange={(e) => setN({ ...n, default_meal_type: e.target.value })}>{MEALS.map((m) => <option key={m}>{m}</option>)}</select>
        <button className="btn btn-primary" onClick={add}><Plus size={16} />Add</button>
      </div>
      <Async s={favs}>{(r) => profiles.map((p) => { const l = r.favorites.filter((f) => f.person_id === p.person_id); return (
        <div key={p.person_id}><p className="muted mt-2 text-xs font-medium">{p.person_name}</p>{l.length ? <ul className="divide-y divide-black/5 dark:divide-white/10">{l.map((f) => <FavRow key={f.favorite_id} f={f} />)}</ul> : <p className="muted py-2 text-sm">No favorites yet.</p>}</div>
      ); })}</Async>
    </section>
  );
}

function Reminders({ p }: { p: Profile }) {
  const { settings, toast, reloadMeta } = useApp();
  const init = (() => { try { return JSON.parse(settings['reminders_' + p.person_id] || '{}'); } catch { return {}; } })();
  const [r, setR] = useState<Record<string, any>>({ enabled: false, Breakfast: '08:00', Lunch: '13:00', 'Evening Snacks': '17:00', Dinner: '20:00', ...init });
  async function save() {
    try { await call('updateSettings', { settings: { ['reminders_' + p.person_id]: r } }); toast('Reminders saved'); reloadMeta(); } catch (e: any) { toast(e.message, 'err'); }
  }
  return (
    <div className="py-2">
      <label className="mb-2 flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={!!r.enabled} onChange={(e) => setR({ ...r, enabled: e.target.checked })} />{p.person_name}</label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{['Breakfast', 'Lunch', 'Evening Snacks', 'Dinner'].map((m) => <div key={m}><label className="label">{m}</label><input type="time" className="input" value={r[m]} onChange={(e) => setR({ ...r, [m]: e.target.value })} /></div>)}</div>
      <button className="btn mt-2" onClick={save}>Save reminders</button>
    </div>
  );
}

export function SettingsPage() {
  const { profiles, settings, toast, reloadMeta, logout } = useApp();
  const [perm, setPerm] = useState(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  const [theme, setTheme] = useState(settings.theme || 'system');
  const [tz, setTz] = useState(settings.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone);

  async function savePrefs() {
    try { await call('updateSettings', { settings: { theme, timezone: tz } }); toast('Preferences saved'); reloadMeta(); } catch (e: any) { toast(e.message, 'err'); }
  }
  async function exportData(format: 'csv' | 'json') {
    try {
      const r = await call<{ filename: string; mimeType: string; content: string }>('exportReport', { format });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([r.content], { type: r.mimeType })); a.download = r.filename; a.click(); URL.revokeObjectURL(a.href);
    } catch (e: any) { toast(e.message, 'err'); }
  }
  return (
    <div className="space-y-4">
      <Title right={<button className="btn" onClick={logout}><LogOut size={16} />Sign out</button>}>Settings</Title>
      <section className="card space-y-4"><h2 className="font-semibold">Profiles</h2>{profiles.map((p) => <ProfileEditor key={p.person_id + p.person_name + p.avatar_url} p={p} />)}</section>
      <Favorites />
      <section className="card">
        <h2 className="mb-1 flex items-center gap-2 font-semibold"><Bell size={16} />Reminders</h2>
        <p className="muted mb-2 text-xs">Reminders are browser notifications. They only fire while DailyBite is open in a browser tab, and some phone browsers don't support them at all.</p>
        {perm === 'default' && <button className="btn btn-primary mb-2" onClick={async () => setPerm(await Notification.requestPermission())}>Allow notifications</button>}
        {perm === 'denied' && <p className="mb-2 text-sm text-unhealthy">Notifications are blocked in your browser settings.</p>}
        {perm === 'unsupported' && <p className="mb-2 text-sm text-unhealthy">This browser doesn't support notifications.</p>}
        {profiles.map((p) => <Reminders key={p.person_id} p={p} />)}
      </section>
      <section className="card">
        <h2 className="mb-3 font-semibold">Preferences</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">Theme</label><select className="input" value={theme} onChange={(e) => setTheme(e.target.value)}><option value="system">Match device</option><option value="light">Light</option><option value="dark">Dark</option></select></div>
          <div><label className="label">Time zone (used by the backend for default dates)</label><input className="input" value={tz} onChange={(e) => setTz(e.target.value)} /></div>
        </div>
        <button className="btn btn-primary mt-3" onClick={savePrefs}>Save preferences</button>
      </section>
      <section className="card">
        <h2 className="mb-1 font-semibold">Export and backup</h2>
        <p className="muted mb-3 text-xs">Downloads every food entry from Google Sheets. The sheet itself is always your master copy.</p>
        <div className="flex gap-2"><button className="btn" onClick={() => exportData('csv')}><Download size={16} />CSV</button><button className="btn" onClick={() => exportData('json')}><Download size={16} />JSON</button></div>
      </section>
    </div>
  );
}

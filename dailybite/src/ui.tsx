import { useState, type ReactNode } from 'react';
import { Cell, Pie, PieChart } from 'recharts';
import { Loader2, Pencil, Trash2, X } from 'lucide-react';
import { call } from './api';
import { useApp, type State } from './ctx';
import { H, U, todayStr, type Entry, type Person } from './lib';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-[#18201B] sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="btn !p-2" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Spinner() { return <div className="grid place-items-center py-10"><Loader2 className="animate-spin text-healthy" /></div>; }

export function Async<T>({ s, children }: { s: State<T>; children: (d: T) => ReactNode }) {
  if (s.error && !s.data) return <div className="card bg-unhealthy-soft text-sm text-unhealthy dark:bg-unhealthy/10">{s.error}</div>;
  if (!s.data) return <Spinner />;
  return <div className={s.loading ? 'opacity-60 transition-opacity' : ''}>{children(s.data)}</div>;
}

export function Title({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-semibold tracking-tight">{children}</h1>{right}</div>;
}

export function Avatar({ name, url, size = 44 }: { name: string; url?: string; size?: number }) {
  const [bad, setBad] = useState(false);
  if (url && !bad) return <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setBad(true)} style={{ width: size, height: size }} className="rounded-full object-cover" />;
  return <div style={{ width: size, height: size }} className="grid place-items-center rounded-full bg-healthy-soft font-semibold text-healthy dark:bg-healthy/20">{name.slice(0, 1).toUpperCase()}</div>;
}

export function Donut({ h, u, size = 132 }: { h: number; u: number; size?: number }) {
  const t = h + u;
  if (!t) return <div style={{ width: size, height: size }} className="muted grid shrink-0 place-items-center rounded-full border-4 border-dashed border-black/10 text-center text-xs dark:border-white/10">No data yet</div>;
  return (
    <div style={{ width: size, height: size }} className="relative shrink-0">
      <PieChart width={size} height={size}>
        <Pie data={[{ v: h }, { v: u }]} dataKey="v" innerRadius={size * 0.33} outerRadius={size * 0.48} startAngle={90} endAngle={-270} stroke="none" paddingAngle={h && u ? 3 : 0} isAnimationActive={false}>
          <Cell fill={H} /><Cell fill={U} />
        </Pie>
      </PieChart>
      <div className="absolute inset-0 grid place-items-center text-lg font-semibold">{Math.round((h / t) * 100)}%</div>
    </div>
  );
}

export function Legend() {
  return <div className="muted flex gap-4 text-xs"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-healthy" />Healthy</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-unhealthy" />Unhealthy</span></div>;
}

const COL: Record<string, string> = { healthy: 'bg-healthy', unhealthy: 'bg-unhealthy', mixed: 'bg-gradient-to-r from-healthy to-unhealthy', none: 'bg-black/10 dark:bg-white/15' };
export function Calendar({ ym, days, mode, selected, onSelect }: { ym: string; days: Record<string, any>; mode: 'dual' | 'combined' | Person; selected?: string | null; onSelect?: (d: string) => void }) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1).getDay(), dim = new Date(y, m, 0).getDate(), today = todayStr();
  const keys = mode === 'dual' ? ['person1', 'person2'] : [mode];
  const st = (ds: string, k: string): string => (k === 'combined' ? days[ds]?.combined : days[ds]?.[k]?.status) || 'none';
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  return (
    <div>
      <div className="muted mb-1 grid grid-cols-7 text-center text-xs">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const ds = `${ym}-${String(d).padStart(2, '0')}`;
          return (
            <button key={i} disabled={!onSelect} onClick={() => onSelect?.(ds)}
              className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-xl text-sm transition ${selected === ds ? 'bg-healthy-soft ring-2 ring-healthy dark:bg-healthy/20' : 'hover:bg-black/5 dark:hover:bg-white/10'} ${ds === today ? 'font-bold' : ''}`}>
              <span>{d}</span>
              <span className="flex gap-0.5">{keys.map((k) => <i key={k} className={`h-1.5 rounded-full ${keys.length > 1 ? 'w-2.5' : 'w-5'} ${COL[st(ds, k)]}`} />)}</span>
            </button>
          );
        })}
      </div>
      <div className="muted mt-3 flex flex-wrap gap-3 text-xs">
        {(['healthy', 'unhealthy', 'mixed', 'none'] as const).map((k) => <span key={k} className="flex items-center gap-1.5"><i className={`h-2 w-4 rounded-full ${COL[k]}`} />{k === 'none' ? 'No records' : k === 'mixed' ? 'Both' : k[0].toUpperCase() + k.slice(1) + ' only'}</span>)}
      </div>
    </div>
  );
}

export function EntryList({ entries, empty = 'No entries yet.' }: { entries: Entry[]; empty?: string }) {
  const { openForm, toast, bump } = useApp();
  const [busy, setBusy] = useState('');
  async function del(e: Entry) {
    if (busy || !confirm(`Delete "${e.food_name}"?`)) return;
    setBusy(e.entry_id);
    try { await call('deleteEntry', { entry_id: e.entry_id }); toast('Deleted from Google Sheets'); bump(); }
    catch (x: any) { toast(x.message, 'err'); } finally { setBusy(''); }
  }
  if (!entries.length) return <p className="muted py-8 text-center text-sm">{empty}</p>;
  return (
    <ul className="divide-y divide-black/5 dark:divide-white/10">
      {entries.map((e) => (
        <li key={e.entry_id} className="flex items-center gap-3 py-3">
          <span className={`h-9 w-1.5 shrink-0 rounded-full ${e.food_category === 'Healthy' ? 'bg-healthy' : 'bg-unhealthy'}`} />
          {e.image_url && <img src={e.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-lg object-cover" />}
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{e.food_name}{e.quantity && <span className="muted font-normal"> ({e.quantity})</span>}</p>
            <p className="muted truncate text-xs">{e.person_name}, {e.meal_type}, {e.entry_date} {e.entry_time}</p>
            {e.notes && <p className="muted truncate text-xs italic">{e.notes}</p>}
          </div>
          <button className="btn !p-2" aria-label="Edit" onClick={() => openForm(e)}><Pencil size={16} /></button>
          <button className="btn btn-danger !p-2" aria-label="Delete" disabled={busy === e.entry_id} onClick={() => del(e)}>{busy === e.entry_id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}</button>
        </li>
      ))}
    </ul>
  );
}

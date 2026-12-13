import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Star } from 'lucide-react';
import { call } from './api';
import { useApp, useData } from './ctx';
import { Async, EntryList, Title } from './ui';
import { addDays, nowTime, prettyDate, todayStr, type Entry, type Fav } from './lib';

export function Tracker() {
  const { profiles, openForm, toast, bump } = useApp();
  const [date, setDate] = useState(todayStr());
  const [busy, setBusy] = useState('');
  const d = useData(() => call<{ entries: Entry[] }>('getEntries', { date, limit: 500 }), [date]);
  const favs = useData(() => call<{ favorites: Fav[] }>('getFavorites'), []);

  async function quickLog(f: Fav) {
    if (busy) return;
    setBusy(f.favorite_id);
    try {
      await call('addEntry', { person_id: f.person_id, food_name: f.food_name, food_category: f.default_category, meal_type: f.default_meal_type, entry_date: todayStr(), entry_time: nowTime(), request_id: crypto.randomUUID() });
      toast(`${f.food_name} saved to Google Sheets`); bump();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(''); }
  }

  return (
    <div>
      <Title right={<button className="btn btn-primary" onClick={() => openForm({ entry_date: date })}><Plus size={16} />Add food</button>}>Daily tracker</Title>
      <div className="card mb-4 flex items-center justify-between">
        <button className="btn !p-2" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><ChevronLeft size={18} /></button>
        <div className="text-center"><input type="date" className="bg-transparent text-center font-semibold outline-none" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /><p className="muted text-xs">{prettyDate(date)}</p></div>
        <button className="btn !p-2" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}><ChevronRight size={18} /></button>
      </div>
      {!!favs.data?.favorites.length && (
        <div className="card mb-4">
          <h2 className="mb-2 flex items-center gap-2 font-semibold"><Star size={16} className="text-healthy" />One-tap favorites</h2>
          {profiles.map((p) => {
            const list = favs.data!.favorites.filter((f) => f.person_id === p.person_id);
            return list.length ? (
              <div key={p.person_id} className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className="muted w-20 text-xs">{p.person_name}</span>
                {list.map((f) => (
                  <button key={f.favorite_id} disabled={!!busy} onClick={() => quickLog(f)} className={`rounded-full px-3 py-1 text-xs font-medium disabled:opacity-50 ${f.default_category === 'Healthy' ? 'bg-healthy-soft text-healthy dark:bg-healthy/20' : 'bg-unhealthy-soft text-unhealthy dark:bg-unhealthy/20'}`}>{busy === f.favorite_id ? 'Saving…' : f.food_name}</button>
                ))}
              </div>
            ) : null;
          })}
          <p className="muted text-xs">Logs with the current date and time.</p>
        </div>
      )}
      <div className="card"><Async s={d}>{(r) => <EntryList entries={[...r.entries].reverse()} empty="No food logged for this day yet." />}</Async></div>
    </div>
  );
}

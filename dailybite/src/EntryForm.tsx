import { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { call } from './api';
import { useApp, useData } from './ctx';
import { Modal } from './ui';
import { MEALS, mealByHour, nowTime, todayStr, type Entry, type Fav } from './lib';

export function EntryForm({ initial, onClose }: { initial: Partial<Entry> | null; onClose: () => void }) {
  const { profiles, toast, bump } = useApp();
  const editing = !!initial?.entry_id;
  const [f, setF] = useState<Record<string, string>>({
    person_id: initial?.person_id || 'person1', food_name: initial?.food_name || '', food_category: initial?.food_category || 'Healthy',
    meal_type: initial?.meal_type || mealByHour(), entry_date: initial?.entry_date || todayStr(), entry_time: initial?.entry_time || nowTime(),
    quantity: initial?.quantity || '', notes: initial?.notes || '', image_url: initial?.image_url || ''
  });
  const [fav, setFav] = useState(false);
  const [saving, setSaving] = useState(false);
  const rid = useRef(crypto.randomUUID()); // one id per form -> double taps can't create duplicates
  const favs = useData(() => call<{ favorites: Fav[] }>('getFavorites', { person_id: f.person_id }), [f.person_id]);
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));

  async function save() {
    if (saving) return;
    if (!f.food_name.trim()) { toast('Enter a food name', 'err'); return; }
    setSaving(true);
    try {
      if (editing) await call('updateEntry', { ...f, entry_id: initial!.entry_id });
      else await call('addEntry', { ...f, request_id: rid.current });
      if (fav && !editing) await call('addFavorite', { person_id: f.person_id, food_name: f.food_name, default_category: f.food_category, default_meal_type: f.meal_type });
      toast(editing ? 'Changes saved to Google Sheets' : 'Saved to Google Sheets');
      bump(); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setSaving(false); }
  }

  return (
    <Modal title={editing ? 'Edit food' : 'Add food'} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {profiles.map((p) => (
            <button key={p.person_id} onClick={() => set('person_id', p.person_id)} className={`btn ${f.person_id === p.person_id ? 'btn-primary' : ''}`}>{p.person_name}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => set('food_category', 'Healthy')} className={`rounded-2xl py-4 text-sm font-semibold transition ${f.food_category === 'Healthy' ? 'bg-healthy text-white' : 'bg-healthy-soft text-healthy dark:bg-healthy/15'}`}>Healthy</button>
          <button onClick={() => set('food_category', 'Unhealthy')} className={`rounded-2xl py-4 text-sm font-semibold transition ${f.food_category === 'Unhealthy' ? 'bg-unhealthy text-white' : 'bg-unhealthy-soft text-unhealthy dark:bg-unhealthy/15'}`}>Unhealthy</button>
        </div>
        <div>
          <label className="label">Food</label>
          <input className="input" autoFocus placeholder="e.g. Oatmeal" maxLength={100} value={f.food_name} onChange={(e) => set('food_name', e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
          {!editing && !!favs.data?.favorites.length && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {favs.data.favorites.map((x) => (
                <button key={x.favorite_id} className="rounded-full bg-black/5 px-3 py-1 text-xs hover:bg-black/10 dark:bg-white/10" onClick={() => setF((p) => ({ ...p, food_name: x.food_name, food_category: x.default_category, meal_type: x.default_meal_type }))}>{x.food_name}</button>
              ))}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Meal</label><select className="input" value={f.meal_type} onChange={(e) => set('meal_type', e.target.value)}>{MEALS.map((m) => <option key={m}>{m}</option>)}</select></div>
          <div><label className="label">Quantity (optional)</label><input className="input" maxLength={50} placeholder="1 bowl" value={f.quantity} onChange={(e) => set('quantity', e.target.value)} /></div>
          <div><label className="label">Date</label><input type="date" className="input" value={f.entry_date} onChange={(e) => set('entry_date', e.target.value)} /></div>
          <div><label className="label">Time</label><input type="time" className="input" value={f.entry_time} onChange={(e) => set('entry_time', e.target.value)} /></div>
        </div>
        <div><label className="label">Notes (optional)</label><input className="input" maxLength={500} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></div>
        <div><label className="label">Photo link (optional, https URL, e.g. a Google Drive image link)</label><input className="input" inputMode="url" placeholder="https://" value={f.image_url} onChange={(e) => set('image_url', e.target.value)} /></div>
        {!editing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fav} onChange={(e) => setFav(e.target.checked)} />Also save as a favorite</label>}
        <button className="btn btn-primary w-full !py-3" disabled={saving} onClick={save}>{saving && <Loader2 size={16} className="animate-spin" />}{saving ? 'Saving to Google Sheets…' : editing ? 'Save changes' : 'Save'}</button>
      </div>
    </Modal>
  );
}

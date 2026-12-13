import { useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { call } from './api';
import { useApp, useData } from './ctx';
import { Async, Calendar, EntryList, Title } from './ui';
import { addMonths, prettyDate, todayStr, type CalRes, type Entry } from './lib';

export function History() {
  const { profiles } = useApp();
  const [ym, setYm] = useState(todayStr().slice(0, 7));
  const [sel, setSel] = useState<string | null>(null);
  const [person, setPerson] = useState('');
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [y, m] = ym.split('-').map(Number);
  const cal = useData(() => call<CalRes>('getCalendar', { year: y, month: m }), [ym]);
  const list = useData(() => {
    const base: Record<string, unknown> = { person_id: person, category: cat, q, limit: 300 };
    if (sel) base.date = sel; else if (!q) { base.from = `${ym}-01`; base.to = `${ym}-31`; }
    return call<{ entries: Entry[]; total: number }>('getEntries', base);
  }, [ym, sel, person, cat, q]);
  const mode = (person || 'combined') as 'combined' | 'person1' | 'person2';
  return (
    <div>
      <Title>Food history</Title>
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <div className="card self-start">
          <div className="mb-3 flex items-center justify-between">
            <button className="btn !p-2" aria-label="Previous month" onClick={() => { setYm(addMonths(ym, -1)); setSel(null); }}><ChevronLeft size={18} /></button>
            <b>{new Date(y, m - 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b>
            <button className="btn !p-2" aria-label="Next month" onClick={() => { setYm(addMonths(ym, 1)); setSel(null); }}><ChevronRight size={18} /></button>
          </div>
          <Async s={cal}>{(c) => <Calendar ym={ym} days={c.days} mode={mode} selected={sel} onSelect={(d) => setSel(sel === d ? null : d)} />}</Async>
        </div>
        <div className="card">
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="relative col-span-2"><Search size={15} className="muted absolute left-3 top-2.5" /><input className="input !pl-9" placeholder="Search food names (all dates)" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <select className="input" value={person} onChange={(e) => setPerson(e.target.value)}><option value="">Everyone</option>{profiles.map((p) => <option key={p.person_id} value={p.person_id}>{p.person_name}</option>)}</select>
            <select className="input" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All foods</option><option>Healthy</option><option>Unhealthy</option></select>
          </div>
          <p className="muted mb-1 text-sm">{sel ? prettyDate(sel) : q ? `Search results` : 'Whole month'}{sel && <button className="ml-2 underline" onClick={() => setSel(null)}>show whole month</button>}</p>
          <Async s={list}>{(r) => <EntryList entries={r.entries} empty="No matching entries." />}</Async>
        </div>
      </div>
    </div>
  );
}

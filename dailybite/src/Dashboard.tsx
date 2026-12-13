import { Plus } from 'lucide-react';
import { call } from './api';
import { useApp, useData } from './ctx';
import { Async, Avatar, Calendar, Donut, EntryList, Legend, Title } from './ui';
import { go, pct, prettyDate, todayStr, type CalRes, type Entry, type StatsRes } from './lib';

export function Dashboard() {
  const { profiles, openForm } = useApp();
  const today = todayStr(), ym = today.slice(0, 7), [y, m] = ym.split('-').map(Number);
  const daily = useData(() => call<StatsRes>('getDailyStats', { date: today }), [today]);
  const monthly = useData(() => call<StatsRes>('getMonthlyStats', { year: y, month: m }), [ym]);
  const recent = useData(() => call<{ entries: Entry[] }>('getEntries', { limit: 8 }), []);
  const cal = useData(() => call<CalRes>('getCalendar', { year: y, month: m }), [ym]);
  const err = daily.error || monthly.error;
  return (
    <div>
      <Title right={<button className="btn btn-primary" onClick={() => openForm(null)}><Plus size={16} />Quick add</button>}>Today, {prettyDate(today)}</Title>
      {err && <div className="card mb-4 bg-unhealthy-soft text-sm text-unhealthy dark:bg-unhealthy/10">{err}</div>}
      <div className="grid gap-4 md:grid-cols-2">
        {profiles.map((p) => {
          const d = daily.data?.persons[p.person_id], mo = monthly.data?.persons[p.person_id];
          return (
            <div key={p.person_id} className="card">
              <div className="mb-4 flex items-center gap-3"><Avatar name={p.person_name} url={p.avatar_url} /><h2 className="text-lg font-semibold">{p.person_name}</h2></div>
              {!d ? <p className="muted py-6 text-sm">Loading from Google Sheets…</p> : (
                <div className="flex items-center gap-5">
                  <Donut h={d.healthy_entries} u={d.unhealthy_entries} />
                  <div className="space-y-1 text-sm">
                    <p><b className="text-healthy">{d.healthy_entries}</b> healthy · {pct(d.healthy_percentage)}</p>
                    <p><b className="text-unhealthy">{d.unhealthy_entries}</b> unhealthy · {pct(d.unhealthy_percentage)}</p>
                    <p className="muted pt-2 text-xs">This month: {mo ? (mo.healthy_percentage === null ? 'No data yet' : `${mo.healthy_percentage}% healthy (${mo.total_entries} entries)`) : '…'}</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Recent entries</h2><button className="muted text-sm underline" onClick={() => go('history')}>See all</button></div>
          <Async s={recent}>{(r) => <EntryList entries={r.entries} empty="Nothing logged yet. Tap Quick add to start." />}</Async>
        </div>
        <div className="card">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">This month</h2><div className="flex items-center gap-3 text-xs">{profiles.map((p, i) => <span key={p.person_id} className="muted">{i === 0 ? 'Left' : 'Right'} bar: {p.person_name}</span>)}</div></div>
          <Async s={cal}>{(c) => <Calendar ym={ym} days={c.days} mode="dual" selected={today} onSelect={() => go('tracker')} />}</Async>
          <div className="mt-2"><Legend /></div>
        </div>
      </div>
    </div>
  );
}

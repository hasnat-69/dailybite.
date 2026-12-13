import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend as RLegend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { call } from './api';
import { useApp, useData } from './ctx';
import { Async, Donut, Legend, Title } from './ui';
import { H, MONTHS, P_COL, U, go, pad, pct, todayStr, type PersonStats, type StatsRes } from './lib';

function StatBlock({ name, t }: { name: string; t: PersonStats }) {
  return (
    <div className="card">
      <h3 className="mb-3 font-semibold">{name}</h3>
      <div className="flex items-center gap-5">
        <Donut h={t.healthy_entries} u={t.unhealthy_entries} />
        <div className="space-y-1 text-sm">
          <p>{t.total_entries} entries · {t.active_days} active days</p>
          <p><b className="text-healthy">{t.healthy_entries}</b> healthy · {pct(t.healthy_percentage)}</p>
          <p><b className="text-unhealthy">{t.unhealthy_entries}</b> unhealthy · {pct(t.unhealthy_percentage)}</p>
        </div>
      </div>
    </div>
  );
}
const Chart = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="card"><h3 className="mb-3 font-semibold">{title}</h3><div className="h-56 w-full">{children}</div></div>
);
const tip = { contentStyle: { borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,.12)' } };

export function Monthly({ arg }: { arg?: string }) {
  const { profiles } = useApp();
  const ym = /^\d{4}-\d{2}$/.test(arg || '') ? arg! : todayStr().slice(0, 7);
  const [y, m] = ym.split('-').map(Number);
  const s = useData(() => call<StatsRes>('getMonthlyStats', { year: y, month: m }), [ym]);
  const nm = (id: 'person1' | 'person2') => profiles.find((p) => p.person_id === id)?.person_name || id;
  return (
    <div>
      <Title right={<input type="month" className="input !w-auto" value={ym} onChange={(e) => e.target.value && go('monthly/' + e.target.value)} />}>Monthly report</Title>
      <Async s={s}>{(r) => {
        const p1 = r.persons.person1, p2 = r.persons.person2;
        const weekly = p1.weekly!.map((w, i) => ({ label: `W${w.week}`, person1: w.healthy_percentage, person2: p2.weekly![i].healthy_percentage }));
        const cmp = [
          { k: 'Healthy %', person1: p1.healthy_percentage, person2: p2.healthy_percentage },
          { k: 'Unhealthy %', person1: p1.unhealthy_percentage, person2: p2.unhealthy_percentage },
          { k: 'Entries', person1: p1.total_entries, person2: p2.total_entries },
          { k: 'Active days', person1: p1.active_days, person2: p2.active_days }
        ];
        return (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3"><StatBlock name={nm('person1')} t={p1} /><StatBlock name={nm('person2')} t={p2} /><StatBlock name="Combined" t={r.combined} /></div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Chart title="Healthy % by week"><ResponsiveContainer><LineChart data={weekly}><CartesianGrid strokeDasharray="3 3" opacity={0.2} /><XAxis dataKey="label" fontSize={12} /><YAxis domain={[0, 100]} fontSize={12} /><Tooltip {...tip} /><RLegend /><Line dataKey="person1" name={nm('person1')} stroke={P_COL.person1} strokeWidth={3} connectNulls /><Line dataKey="person2" name={nm('person2')} stroke={P_COL.person2} strokeWidth={3} connectNulls /></LineChart></ResponsiveContainer></Chart>
              <Chart title={`${nm('person1')} vs ${nm('person2')}`}><ResponsiveContainer><BarChart data={cmp}><CartesianGrid strokeDasharray="3 3" opacity={0.2} /><XAxis dataKey="k" fontSize={12} /><YAxis fontSize={12} /><Tooltip {...tip} /><RLegend /><Bar dataKey="person1" name={nm('person1')} fill={P_COL.person1} radius={[6, 6, 0, 0]} /><Bar dataKey="person2" name={nm('person2')} fill={P_COL.person2} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></Chart>
              {(['person1', 'person2'] as const).map((id) => (
                <Chart key={id} title={`Daily activity: ${nm(id)}`}><ResponsiveContainer><BarChart data={r.persons[id].daily!.map((d) => ({ day: +d.date.slice(8), Healthy: d.healthy, Unhealthy: d.unhealthy }))}><CartesianGrid strokeDasharray="3 3" opacity={0.2} /><XAxis dataKey="day" fontSize={11} /><YAxis allowDecimals={false} fontSize={12} /><Tooltip {...tip} /><Bar dataKey="Healthy" stackId="a" fill={H} /><Bar dataKey="Unhealthy" stackId="a" fill={U} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></Chart>
              ))}
              {(['person1', 'person2'] as const).map((id) => (
                <div key={id} className="card">
                  <h3 className="mb-2 font-semibold">Most logged: {nm(id)}</h3>
                  {!r.persons[id].top_foods!.length ? <p className="muted text-sm">No data yet</p> : (
                    <ol className="space-y-1.5 text-sm">{r.persons[id].top_foods!.map((f) => (
                      <li key={f.food_name} className="flex items-center gap-2"><i className={`h-2.5 w-2.5 rounded-full ${f.healthy >= f.unhealthy ? 'bg-healthy' : 'bg-unhealthy'}`} /><span className="flex-1 truncate">{f.food_name}</span><b>{f.count}×</b></li>
                    ))}</ol>
                  )}
                </div>
              ))}
            </div>
            <Legend />
          </div>
        );
      }}</Async>
    </div>
  );
}

export function Yearly() {
  const { profiles } = useApp();
  const [year, setYear] = useState(new Date().getFullYear());
  const [scope, setScope] = useState<'combined' | 'person1' | 'person2'>('combined');
  const s = useData(() => call<StatsRes>('getYearlyStats', { year }), [year]);
  const nm = (id: 'person1' | 'person2') => profiles.find((p) => p.person_id === id)?.person_name || id;
  return (
    <div>
      <Title right={<div className="flex items-center gap-2"><button className="btn" onClick={() => setYear(year - 1)}>‹</button><b className="w-14 text-center">{year}</b><button className="btn" onClick={() => setYear(year + 1)}>›</button></div>}>Yearly report</Title>
      <Async s={s}>{(r) => {
        const cur = scope === 'combined' ? r.combined : r.persons[scope];
        const data = cur.months!.map((mo) => ({ name: MONTHS[mo.month - 1], entries: mo.total_entries, healthy: mo.healthy_percentage, unhealthy: mo.unhealthy_percentage }));
        return (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3"><StatBlock name={nm('person1')} t={r.persons.person1} /><StatBlock name={nm('person2')} t={r.persons.person2} /><StatBlock name="Combined" t={r.combined} /></div>
            <div className="flex gap-2">{(['combined', 'person1', 'person2'] as const).map((k) => <button key={k} onClick={() => setScope(k)} className={`btn ${scope === k ? 'btn-primary' : ''}`}>{k === 'combined' ? 'Combined' : nm(k)}</button>)}</div>
            <Chart title="12-month trend"><ResponsiveContainer><ComposedChart data={data}><CartesianGrid strokeDasharray="3 3" opacity={0.2} /><XAxis dataKey="name" fontSize={12} /><YAxis yAxisId="l" allowDecimals={false} fontSize={12} /><YAxis yAxisId="r" orientation="right" domain={[0, 100]} fontSize={12} /><Tooltip {...tip} /><RLegend /><Bar yAxisId="l" dataKey="entries" name="Entries" fill="#9CA3AF" opacity={0.35} radius={[6, 6, 0, 0]} /><Line yAxisId="r" dataKey="healthy" name="Healthy %" stroke={H} strokeWidth={3} connectNulls /><Line yAxisId="r" dataKey="unhealthy" name="Unhealthy %" stroke={U} strokeWidth={3} connectNulls /></ComposedChart></ResponsiveContainer></Chart>
            <div className="card">
              <h3 className="mb-3 font-semibold">Months (tap to open the monthly report)</h3>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {cur.months!.map((mo) => (
                  <button key={mo.month} onClick={() => go(`monthly/${year}-${pad(mo.month)}`)} className="rounded-xl bg-black/5 p-3 text-left transition hover:bg-black/10 dark:bg-white/10">
                    <p className="text-sm font-semibold">{MONTHS[mo.month - 1]}</p>
                    <p className={`text-lg font-semibold ${mo.healthy_percentage === null ? 'muted' : 'text-healthy'}`}>{mo.healthy_percentage === null ? '–' : `${mo.healthy_percentage}%`}</p>
                    <p className="muted text-xs">{mo.total_entries} entries</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      }}</Async>
    </div>
  );
}

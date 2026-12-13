import { useEffect, useState } from 'react';

export type Person = 'person1' | 'person2';
export type Category = 'Healthy' | 'Unhealthy';
export const MEALS = ['Breakfast', 'Lunch', 'Evening Snacks', 'Dinner', 'Other'] as const;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const H = '#2F855A';
export const U = '#DC6262';
export const P_COL: Record<Person, string> = { person1: '#3B7A9E', person2: '#8B6FB3' };

export interface Entry {
  entry_id: string; person_id: Person; person_name: string; food_name: string; food_category: Category;
  meal_type: string; quantity: string; entry_date: string; entry_time: string; notes: string; image_url: string;
  created_at: string; updated_at: string;
}
export interface Profile { person_id: Person; person_name: string; avatar_url: string; created_at: string }
export interface Fav { favorite_id: string; person_id: Person; food_name: string; default_category: Category; default_meal_type: string }
export interface Tally {
  total_entries: number; healthy_entries: number; unhealthy_entries: number;
  healthy_percentage: number | null; unhealthy_percentage: number | null; active_days: number;
}
export interface PersonStats extends Tally {
  entries?: Entry[];
  weekly?: (Tally & { week: number; label: string })[];
  daily?: { date: string; healthy: number; unhealthy: number }[];
  top_foods?: { food_name: string; count: number; healthy: number; unhealthy: number }[];
  months?: (Tally & { month: number })[];
}
export interface StatsRes { persons: Record<Person, PersonStats>; combined: PersonStats }
export interface CalRes { days: Record<string, any> }

export const pad = (n: number) => String(n).padStart(2, '0');
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return todayStr(d); };
export const addMonths = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const mealByHour = () => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 18 ? 'Evening Snacks' : 'Dinner'; };
export const pct = (v: number | null) => (v === null ? 'No data yet' : `${v}%`);
export const prettyDate = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export function useRoute() {
  const [h, setH] = useState(location.hash);
  useEffect(() => { const f = () => setH(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const [page = 'dashboard', arg] = h.replace(/^#\/?/, '').split('/');
  return { page: page || 'dashboard', arg };
}
export const go = (p: string) => { location.hash = '/' + p; };

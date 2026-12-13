import type { VercelRequest, VercelResponse } from '@vercel/node';
import { env, isAuthed } from './_lib';

const ALLOWED = new Set([
  'initialize', 'addEntry', 'updateEntry', 'deleteEntry', 'getEntries', 'getDailyStats', 'getMonthlyStats',
  'getYearlyStats', 'getCalendar', 'getProfiles', 'updateProfile', 'getFavorites', 'addFavorite',
  'updateFavorite', 'deleteFavorite', 'getSettings', 'updateSettings', 'exportReport', 'rebuildSummaries'
]);
const fail = (res: VercelResponse, status: number, code: string, message: string) =>
  res.status(status).json({ ok: false, error: { code, message } });

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return fail(res, 405, 'METHOD', 'POST only');
  if (!isAuthed(req.headers.cookie)) return fail(res, 401, 'UNAUTHORIZED', 'Please sign in.');
  const { action, ...params } = (req.body || {}) as Record<string, unknown>;
  if (typeof action !== 'string' || !ALLOWED.has(action)) return fail(res, 400, 'UNKNOWN_ACTION', 'Unknown action');
  if (!env('GAS_URL') || !env('GAS_SECRET')) return fail(res, 500, 'CONFIG', 'GAS_URL / GAS_SECRET are not set on the server.');
  try {
    const r = await fetch(env('GAS_URL'), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...params, action, token: env('GAS_SECRET') }),
      redirect: 'follow'
    });
    const text = await r.text();
    let json: any;
    try { json = JSON.parse(text); } catch { return fail(res, 502, 'BAD_GATEWAY', 'Google Apps Script returned an unexpected response. Check the deployment access is set to "Anyone".'); }
    if (json?.error?.code === 'UNAUTHORIZED') return fail(res, 500, 'CONFIG', 'GAS_SECRET does not match the API_SECRET in Apps Script.');
    return res.status(200).json(json);
  } catch {
    return fail(res, 502, 'NETWORK', 'Could not reach Google Apps Script.');
  }
}

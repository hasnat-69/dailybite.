export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}
/** All data goes through the Vercel proxy -> Apps Script -> Google Sheets. */
export async function call<T = any>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch('/api/call', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...params }) });
  } catch { throw new ApiError('NETWORK', 'No connection. Check your internet and try again.'); }
  const j = await r.json().catch(() => null);
  if (r.status === 401) window.dispatchEvent(new Event('dailybite:unauth'));
  if (!j || !j.ok) throw new ApiError(j?.error?.code || 'ERROR', j?.error?.message || `Request failed (${r.status})`);
  return j.data as T;
}

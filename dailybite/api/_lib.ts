import { createHash, createHmac, timingSafeEqual } from 'crypto';

const NAME = 'db_session';
export const MAX_AGE = 60 * 60 * 24 * 30;
export const env = (k: string) => process.env[k] || '';

const mac = (p: string) => createHmac('sha256', env('SESSION_SECRET')).update(p).digest('hex');

export function safeEq(a: string, b: string) {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}
export function makeToken() { const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE); return `${exp}.${mac(exp)}`; }
export function isAuthed(cookie?: string): boolean {
  if (env('SESSION_SECRET').length < 16) return false;
  const part = (cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(NAME + '='));
  if (!part) return false;
  const [exp, sig] = decodeURIComponent(part.slice(NAME.length + 1)).split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEq(sig, mac(exp));
}
export function cookieHeader(value: string, maxAge: number, secure: boolean) {
  return `${NAME}=${encodeURIComponent(value)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

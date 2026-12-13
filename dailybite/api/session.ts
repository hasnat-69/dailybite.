import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cookieHeader, env, isAuthed, MAX_AGE, makeToken, safeEq } from './_lib';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const secure = req.headers['x-forwarded-proto'] === 'https';
  if (req.method === 'GET') return res.status(200).json({ authed: isAuthed(req.headers.cookie) });
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', cookieHeader('', 0, secure));
    return res.status(200).json({ authed: false });
  }
  if (req.method === 'POST') {
    if (!env('APP_PASSWORD') || env('SESSION_SECRET').length < 16) {
      return res.status(500).json({ error: 'Server is missing APP_PASSWORD or SESSION_SECRET.' });
    }
    const pw = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!safeEq(pw, env('APP_PASSWORD'))) {
      await new Promise((r) => setTimeout(r, 800)); // slow down guessing
      return res.status(401).json({ error: 'Wrong password.' });
    }
    res.setHeader('Set-Cookie', cookieHeader(makeToken(), MAX_AGE, secure));
    return res.status(200).json({ authed: true });
  }
  return res.status(405).json({ error: 'Method not allowed' });
}

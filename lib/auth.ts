import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { query } from './db';

export type Role = 'resident' | 'concierge' | 'manager';
export type Account = { id: number; site_id: number; name: string; role: Role; unit: string | null; site: string };
const sessionName = 'midpoint_session';
const duration = 8 * 60 * 60;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export async function currentAccount(): Promise<Account | undefined> {
  const token = (await cookies()).get(sessionName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  const { rows } = await query<Account>(
    `SELECT a.id, a.site_id, a.name, a.role, a.unit, s.name AS site
     FROM sessions t JOIN accounts a ON a.id = t.account_id JOIN sites s ON s.id = a.site_id
     WHERE t.token_hash = $1 AND t.expires_at > now() AND a.active`, [digest(token)],
  );
  return rows[0];
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(sessionName)?.value;
  if (token) await query('DELETE FROM sessions WHERE token_hash = $1', [digest(token)]);
  jar.delete(sessionName);
}

export async function startSession(id: number) {
  await endSession();
  const token = randomBytes(32).toString('hex');
  await query('DELETE FROM sessions WHERE expires_at <= now()');
  await query("INSERT INTO sessions VALUES ($1, $2, now() + $3 * interval '1 second')", [digest(token), id, duration]);
  (await cookies()).set(sessionName, token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE !== 'false',
    sameSite: 'lax',
    maxAge: duration,
    path: '/',
  });
}

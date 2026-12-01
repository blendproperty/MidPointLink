'use server';

import { randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { currentAccount, endSession, startSession } from '../lib/auth';
import { query } from '../lib/db';
import { localDate } from '../lib/dates';
import { verifyPassword } from '../lib/password.mjs';

function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

function id(data: FormData, name: string) {
  const value = Number(field(data, name));
  return Number.isInteger(value) && value > 0 && value <= 2147483647 ? value : null;
}

function message(section: string, status: string): never {
  redirect(`/?view=${section}&status=${status}`);
}

export async function signIn(data: FormData) {
  const email = field(data, 'email').toLowerCase();
  const password = data.get('password');
  if (!email || email.length > 254 || typeof password !== 'string' || !password || password.length > 256) {
    message('home', 'login');
  }

  const { rows } = await query<{ id: number; password_hash: string }>(
    'SELECT id, password_hash FROM accounts WHERE email = $1 AND active', [email],
  );
  const account = rows[0];
  if (account) {
    const bucket = 'account:' + account.id;
    const limit = await query<{ attempts: number }>(
      `INSERT INTO login_limits (bucket, attempts) VALUES ($1, 1)
       ON CONFLICT (bucket) DO UPDATE SET
       attempts = CASE WHEN login_limits.started_at <= now() - interval '10 minutes' THEN 1 ELSE least(login_limits.attempts + 1, 6) END,
       started_at = CASE WHEN login_limits.started_at <= now() - interval '10 minutes' THEN now() ELSE login_limits.started_at END
       RETURNING attempts`, [bucket],
    );
    if (limit.rows[0].attempts > 5) message('home', 'login');
  }
  const dummy = '00000000000000000000000000000000:' + '0'.repeat(128);
  if (!(await verifyPassword(password, account?.password_hash ?? dummy)) || !account) message('home', 'login');
  await startSession(account.id);
  redirect('/');
}

export async function signOut() {
  await endSession();
  redirect('/');
}

export async function createVisit(data: FormData) {
  const account = await currentAccount();
  if (account?.role !== 'resident') message('visits', 'denied');
  const guest = field(data, 'guest');
  const starts = localDate(field(data, 'starts'));
  const ends = localDate(field(data, 'ends'));
  if (!guest || guest.length > 100 || !starts || !ends || ends.getTime() <= Date.now()
      || starts.getTime() < Date.now() - 300000 || ends <= starts
      || ends.getTime() - starts.getTime() > 7 * 86400000) message('visits', 'invalid');
  const code = randomBytes(6).toString('hex').toUpperCase();
  await query('INSERT INTO visits (site_id, resident_id, guest, code, starts_at, ends_at) VALUES ($1, $2, $3, $4, $5, $6)',
    [account.site_id, account.id, guest, code, starts, ends]);
  message('visits', 'saved');
}

export async function revokeVisit(data: FormData) {
  const account = await currentAccount();
  if (account?.role !== 'resident') message('visits', 'denied');
  const updated = await query(
    'UPDATE visits SET revoked_at = now() WHERE id = $1 AND site_id = $2 AND resident_id = $3 AND revoked_at IS NULL AND arrived_at IS NULL',
    [id(data, 'id'), account.site_id, account.id],
  );
  message('visits', updated.rowCount ? 'saved' : 'unavailable');
}

export async function recordVisit(data: FormData) {
  const account = await currentAccount();
  if (!account || account.role === 'resident') message('visits', 'denied');
  const code = field(data, 'code').toUpperCase().replace(/[\s-]/g, '');
  const operation = field(data, 'operation');
  if (!/^[A-F0-9]{12}$/.test(code) || !['arrive', 'depart'].includes(operation)) message('visits', 'invalid');
  const update = operation === 'arrive'
    ? 'arrived_at = now(), arrived_by = $3 WHERE arrived_at IS NULL AND revoked_at IS NULL AND starts_at <= now() AND ends_at > now()'
    : 'departed_at = now(), departed_by = $3 WHERE arrived_at IS NOT NULL AND departed_at IS NULL';
  const result = await query(`UPDATE visits SET ${update} AND site_id = $1 AND code = $2`, [account.site_id, code, account.id]);
  message('visits', result.rowCount ? 'saved' : 'pass');
}

export async function publishNotice(data: FormData) {
  const account = await currentAccount();
  if (account?.role !== 'manager') message('notices', 'denied');
  const title = field(data, 'title');
  const body = field(data, 'body');
  if (!title || title.length > 120 || !body || body.length > 3000) message('notices', 'invalid');
  await query('INSERT INTO notices (site_id, author_id, title, body) VALUES ($1, $2, $3, $4)', [account.site_id, account.id, title, body]);
  message('notices', 'saved');
}

export async function createRequest(data: FormData) {
  const account = await currentAccount();
  if (account?.role !== 'resident') message('requests', 'denied');
  const title = field(data, 'title');
  const detail = field(data, 'detail');
  if (!title || title.length > 120 || !detail || detail.length > 3000) message('requests', 'invalid');
  await query('INSERT INTO requests (site_id, resident_id, title, detail) VALUES ($1, $2, $3, $4)', [account.site_id, account.id, title, detail]);
  message('requests', 'saved');
}

export async function updateRequest(data: FormData) {
  const account = await currentAccount();
  if (account?.role !== 'manager') message('requests', 'denied');
  const status = field(data, 'status');
  if (!['Open', 'In progress', 'Resolved'].includes(status)) message('requests', 'invalid');
  const result = await query('UPDATE requests SET status = $1 WHERE id = $2 AND site_id = $3', [status, id(data, 'id'), account.site_id]);
  message('requests', result.rowCount ? 'saved' : 'unavailable');
}

export async function bookFacility(data: FormData) {
  const account = await currentAccount();
  if (account?.role !== 'resident') message('bookings', 'denied');
  const start = localDate(field(data, 'date') + 'T' + field(data, 'hour') + ':00');
  if (!start || start.getTime() <= Date.now() || start.getTime() > Date.now() + 30 * 86400000) message('bookings', 'invalid');
  const result = await query(
    `INSERT INTO bookings (site_id, facility_id, resident_id, starts_at)
     SELECT site_id, id, $3, $4 FROM facilities WHERE site_id = $1 AND id = $2
     ON CONFLICT (site_id, facility_id, starts_at) WHERE cancelled_at IS NULL DO NOTHING`,
    [account.site_id, id(data, 'facility'), account.id, start],
  );
  message('bookings', result.rowCount ? 'saved' : 'slot');
}

export async function cancelBooking(data: FormData) {
  const account = await currentAccount();
  if (account?.role !== 'resident') message('bookings', 'denied');
  const result = await query(
    'UPDATE bookings SET cancelled_at = now() WHERE id = $1 AND site_id = $2 AND resident_id = $3 AND cancelled_at IS NULL AND starts_at > now()',
    [id(data, 'id'), account.site_id, account.id],
  );
  message('bookings', result.rowCount ? 'saved' : 'unavailable');
}

import { Pool } from 'pg';
import { createInterface } from 'node:readline/promises';
import { hashPassword } from './password.mjs';

const [command, site, ...args] = process.argv.slice(2).map((value) => value.trim());
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
try {
  if (!site || site.length > 120) throw new Error('Provide a property name (up to 120 characters).');
  if (command === 'site') {
    await pool.query('INSERT INTO sites (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [site]);
  } else {
    const { rows } = await pool.query('SELECT id FROM sites WHERE name = $1', [site]);
    if (!rows.length) throw new Error('Create the site first.');
    const siteId = rows[0].id;
    if (command === 'account') {
      const [name, address, role, unit] = args;
      const email = address?.toLowerCase();
      if (!name || name.length > 100 || !email || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
        || !['manager', 'resident', 'concierge'].includes(role) || (role === 'resident' && !unit) || (unit && unit.length > 50))
        throw new Error('Use: account SITE NAME EMAIL manager|resident|concierge [UNIT]. Residents require a unit.');
      if (process.stdin.isTTY) throw new Error('Pipe the initial password through standard input without a terminal echo.');
      const input = createInterface({ input: process.stdin });
      let password;
      for await (const line of input) { password = line; break; }
      if (!password || password.length < 16 || password.length > 256) throw new Error('Use a 16–256 character password.');
      await pool.query('INSERT INTO accounts (site_id, name, email, role, unit, password_hash) VALUES ($1, $2, $3, $4, $5, $6)',
        [siteId, name, email, role, unit || null, await hashPassword(password)]);
    } else if (command === 'facility') {
      const [name] = args;
      if (!name || name.length > 120) throw new Error('Provide a facility name (up to 120 characters).');
      await pool.query('INSERT INTO facilities (site_id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING', [siteId, name]);
    } else if (command === 'contact') {
      const [name, phone] = args;
      if (!name || name.length > 120 || !phone || !/^\+?[0-9][0-9 ()-]{2,29}$/.test(phone)) throw new Error('Provide a contact name and phone number.');
      await pool.query('INSERT INTO directory (site_id, name, phone) VALUES ($1, $2, $3) ON CONFLICT (site_id, name) DO UPDATE SET phone = excluded.phone', [siteId, name, phone]);
    } else {
      throw new Error('Use site, account, facility or contact.');
    }
  }
  console.log('Saved.');
} catch (error) {
  console.error(error.code === '23505' ? 'That account already exists.' : error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}

import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const suffix = randomBytes(5).toString('hex');
const site = 'Test property ' + suffix;
const otherSite = 'Other test property ' + suffix;
const password = randomBytes(20).toString('hex');
const email = (role: string) => role + '.' + suffix + '@example.test';

function setup(args: string[], input?: string) {
  execFileSync('docker', ['compose', '-p', 'midpointlink', '--profile', 'tools', 'run', '--rm', '-T', 'setup', ...args],
    { input: input && input + '\n', stdio: ['pipe', 'pipe', 'pipe'], timeout: 45000 });
}

function localTime(date: Date) {
  return new Date(date.getTime() + 7200000).toISOString().slice(0, 16);
}

async function login(page: Page, role: string) {
  await page.goto('/');
  await page.getByLabel('Email address').fill(email(role));
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /^Welcome,/ })).toBeVisible();
}

test('resident and staff workflows through Traefik and PostgreSQL', async ({ browser, request }, info) => {
  test.setTimeout(180000);
  expect((await request.get('/api/health')).ok()).toBe(true);
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toContain('192x192');

  setup(['site', site]);
  setup(['site', otherSite]);
  setup(['account', site, 'Test Resident', email('resident'), 'resident', '101'], password);
  setup(['account', site, 'Second Resident', email('second'), 'resident', '102'], password);
  setup(['account', site, 'Test Manager', email('manager'), 'manager'], password);
  setup(['account', site, 'Test Concierge', email('concierge'), 'concierge'], password);
  setup(['account', otherSite, 'Other Concierge', email('other'), 'concierge'], password);
  setup(['facility', site, 'Meeting room']);
  setup(['contact', site, 'Property office', '+27 11 555 0100']);

  const resident = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  const manager = await browser.newPage();
  const concierge = await browser.newPage();
  const second = await browser.newPage();
  const outsider = await browser.newPage();
  await resident.goto('/');
  await resident.screenshot({ path: info.outputPath('login-mobile.png') });
  await Promise.all([
    login(resident, 'resident'), login(manager, 'manager'), login(concierge, 'concierge'),
    login(second, 'second'), login(outsider, 'other'),
  ]);
  await resident.screenshot({ path: info.outputPath('overview-mobile.png') });
  await manager.screenshot({ path: info.outputPath('overview-desktop.png') });

  await manager.goto('/?view=notices');
  await manager.getByLabel('Title').fill('Lift servicing');
  await manager.getByLabel('Message').fill('The west lift will be serviced tomorrow.');
  await manager.getByRole('button', { name: 'Publish notice' }).click();
  await expect(manager.getByRole('status')).toHaveText('Changes saved.');
  await resident.goto('/?view=notices');
  await expect(resident.getByRole('heading', { name: 'Lift servicing' })).toBeVisible();
  await expect(resident.getByRole('button', { name: 'Publish notice' })).toHaveCount(0);
  await outsider.goto('/?view=notices');
  await expect(outsider.getByRole('heading', { name: 'Lift servicing' })).toHaveCount(0);

  await resident.goto('/?view=visits');
  await resident.getByLabel('Guest name').fill('Test Visitor');
  await resident.getByLabel('Valid from').fill(localTime(new Date(Date.now() - 85000)));
  await resident.getByLabel('Valid until').fill(localTime(new Date(Date.now() + 3600000)));
  await resident.getByRole('button', { name: 'Create pass' }).click();
  await expect(resident.locator('code')).toHaveText(/^[A-F0-9]{4}( [A-F0-9]{4}){2}$/);
  const code = await resident.locator('code').innerText();
  await second.goto('/?view=visits');
  await expect(second.getByRole('heading', { name: 'Test Visitor' })).toHaveCount(0);
  await outsider.goto('/?view=visits');
  await outsider.getByLabel('Visitor pass code').fill(code);
  await outsider.getByRole('button', { name: 'Record arrival' }).click();
  await expect(outsider.getByRole('main').getByRole('alert')).toContainText('No eligible visit');
  await concierge.goto('/?view=visits');
  await concierge.getByLabel('Visitor pass code').fill(code);
  await concierge.getByRole('button', { name: 'Record arrival' }).click();
  await expect(concierge.getByText('On site')).toBeVisible();
  await concierge.getByLabel('Visitor pass code').fill(code);
  await concierge.getByRole('button', { name: 'Record arrival' }).click();
  await expect(concierge.getByRole('main').getByRole('alert')).toContainText('No eligible visit');
  await concierge.getByLabel('Visitor pass code').fill(code);
  await concierge.getByRole('button', { name: 'Record departure' }).click();
  await expect(concierge.getByText('Departed', { exact: true })).toBeVisible();
  await resident.reload();
  await expect(resident.getByText('Departed', { exact: true })).toBeVisible();

  const slot = localTime(new Date(Date.now() + 86400000));
  for (const page of [resident, second]) {
    await page.goto('/?view=bookings');
    await page.getByLabel('Date', { exact: true }).fill(slot.slice(0, 10));
    await page.getByLabel('Start time').selectOption(slot.slice(11, 13));
    await page.getByRole('button', { name: 'Reserve time' }).click();
  }
  await expect(resident.getByRole('button', { name: 'Cancel booking' })).toBeVisible();
  await expect(second.getByRole('main').getByRole('alert')).toContainText('That time is unavailable');
  await resident.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(resident.getByRole('status')).toHaveText('Changes saved.');
  await expect(resident.getByText('No upcoming bookings.')).toBeVisible();

  await resident.goto('/?view=requests');
  await resident.getByLabel('Subject').fill('Lobby light');
  await resident.getByLabel('What needs attention?').fill('One bulb has failed.');
  await resident.getByRole('button', { name: 'Submit request' }).click();
  await expect(resident.getByRole('status')).toHaveText('Changes saved.');
  await manager.goto('/?view=requests');
  await manager.getByLabel('Status').selectOption('In progress');
  await manager.getByRole('button', { name: 'Update status' }).click();
  await expect(manager.getByRole('status')).toHaveText('Changes saved.');
  await resident.reload();
  await expect(resident.getByText('In progress', { exact: true })).toBeVisible();

  await resident.goto('/?view=directory');
  await expect(resident.getByRole('link', { name: '+27 11 555 0100' })).toHaveAttribute('href', 'tel:+27115550100');
  await resident.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => resident.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await resident.context().setOffline(true);
  await resident.reload();
  await expect(resident.getByRole('heading', { name: 'You’re offline' })).toBeVisible();
  await expect(resident.getByText('Property office')).toHaveCount(0);
  await resident.context().setOffline(false);
  await resident.goto('/');
  await resident.getByRole('button', { name: 'Sign out' }).click();
  await expect(resident.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

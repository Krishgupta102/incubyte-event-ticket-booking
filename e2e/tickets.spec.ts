import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const email = () => 'customer-' + randomUUID() + '@example.test';
const password = () => randomUUID();
const capture = process.env.CAPTURE_SCREENSHOTS === '1';

async function signIn(page: Page, address: string, secret: string, register = false) {
  await page.goto('/');
  if (register) await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Email').fill(address);
  await page.getByLabel('Password').fill(secret);
  await page.getByRole('button', { name: register ? 'Register' : 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
}

test('customer discovers, books and cancels with availability restored', async ({ page }) => {
  await signIn(page, email(), password(), true);
  const card = page.getByRole('article', { name: 'After Hours Jazz' });
  await expect(card).toBeVisible();
  if (capture) await page.screenshot({ path: 'docs/screenshots/explore.png', fullPage: true });
  await page.getByLabel('Event name').fill('After Hours');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  const initial = Number((await card.getByText(/seats? available/).innerText()).split(' ')[0]);

  await card.getByRole('button', { name: 'Book', exact: true }).click();
  await card.getByRole('combobox', { name: 'Tickets', exact: true }).selectOption('2');
  await card.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByText('Booking confirmed.')).toBeVisible();
  await expect(card.getByText(initial - 2 + ' seats available')).toBeVisible();
  await page.getByRole('button', { name: 'My bookings' }).click();
  await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();
  await expect(page.getByText('$56.00')).toBeVisible();
  if (capture) await page.screenshot({ path: 'docs/screenshots/bookings.png', fullPage: true });
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel booking' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Explore' }).click();
  await expect(card.getByText(initial + ' seats available')).toBeVisible();
});

test('administrator creates, edits, adds seats and confirms deletion', async ({ page }) => {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Seed the local admin and set ADMIN_EMAIL and ADMIN_PASSWORD');
  await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Create event' }).click();
  const dialog = page.getByRole('dialog');
  const name = 'City Lights Workshop';
  await dialog.getByLabel('Event code').fill('E2E-' + randomUUID().slice(0, 8));
  await dialog.getByLabel('Event name').fill(name);
  await dialog.getByLabel('Venue').fill('Studio North');
  await dialog.getByLabel('Category').fill('Conference');
  await dialog.getByLabel('Start date and time (UTC)').fill(new Date(Date.now() + 86_400_000).toISOString().slice(0, 16));
  await dialog.getByLabel('Ticket price').fill('24.50');
  await dialog.getByLabel('Initial seats').fill('8');
  if (capture) await page.screenshot({ path: 'docs/screenshots/admin.png', animations: 'disabled' });
  await dialog.getByRole('button', { name: 'Create event' }).click();
  await expect(dialog).toHaveCount(0);
  const card = page.getByRole('article', { name: /City Lights Workshop/ });
  await card.getByRole('button', { name: 'Edit' }).click();
  await dialog.getByLabel('Event name').fill(name + ' Live');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(card.getByRole('heading')).toHaveText(name + ' Live');
  await card.getByRole('button', { name: 'Add seats' }).click();
  await dialog.getByLabel('Seats to add').fill('4');
  await dialog.getByRole('button', { name: 'Add seats' }).click();
  await expect(card.getByText('12 seats available')).toBeVisible();
  await card.getByRole('button', { name: 'Delete' }).click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Delete' }).click();
  await dialog.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(card).toHaveCount(0);
});

test('mobile registration and keyboard access fit the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, email(), password(), true);
  const card = page.getByRole('article', { name: 'After Hours Jazz' });
  const book = card.getByRole('button', { name: 'Book', exact: true });
  await book.focus();
  await page.keyboard.press('Enter');
  await expect(card.getByRole('combobox', { name: 'Tickets', exact: true })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  if (capture) {
    await card.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('heading', { name: 'Upcoming events' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'docs/screenshots/mobile.png' });
  }
});

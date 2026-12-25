import { test, expect } from '@playwright/test';

const customerPassword = process.env.DEV_CUSTOMER_PASSWORD;
const adminPassword = process.env.DEV_ADMIN_PASSWORD;

if (!customerPassword || !adminPassword) {
  throw new Error('Set DEV_CUSTOMER_PASSWORD and DEV_ADMIN_PASSWORD in .env before running Playwright tests.');
}

test('reader checkout return, guest save merge, separate admin verification, and access denial', async ({ browser }) => {
  const customerContext = await browser.newContext();
  const adminContext = await browser.newContext();
  const page = await customerContext.newPage();
  const adminPage = await adminContext.newPage();

  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  adminPage.on('pageerror', (e) => errors.push(e.message));

  try {
    // Guest saves book and persists across reload
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Popular books' })).toBeVisible();
    await page.getByRole('button', { name: 'Save The Midnight Library', exact: true }).click();
    await page.goto('/saved');
    await expect(page.getByRole('link', { name: 'The Midnight Library', exact: true })).toBeVisible();

    // Guest checkout redirects to login and preserves pending order + quantity
    await page.goto('/books/1');
    await page.getByRole('button', { name: 'Order now' }).click();
    await expect(page).toHaveURL(/login/);
    await expect(page.getByRole('button', { name: /Demo/i })).toHaveCount(0);
    await page.getByLabel('Email address').fill('sara@folio.demo');
    await page.getByLabel('Password', { exact: true }).fill(customerPassword);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Increase quantity' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Place order' }).click();
    await expect(page).toHaveURL(/orders/);
    await expect(page.getByText('Your next chapter is on its way.')).toBeVisible();
    await expect(page.getByText('Quantity 2 ×')).toBeVisible();

    // Order persists across reload and guest save merged into PostgreSQL account
    await page.reload();
    await expect(page.getByText('Order #1003', { exact: true })).toBeVisible();
    await page.goto('/saved');
    await expect(page.getByRole('link', { name: 'The Midnight Library', exact: true })).toBeVisible();

    // Stock decremented from 3 -> 1
    await page.goto('/books/1');
    await expect(page.getByText('Only 1 copy left')).toBeVisible();

    // Customer denied admin URLs
    await page.goto('/admin/books');
    await expect(page.getByText('Your customer account doesn’t have administrator access.')).toBeVisible();
    await page.goto('/admin/orders');
    await expect(page.getByText('Your customer account doesn’t have administrator access.')).toBeVisible();

    // Separate admin browser context sees Order #1003 and updated stock
    await adminPage.goto('/login');
    await adminPage.getByLabel('Email address').fill('admin@folio.demo');
    await adminPage.getByLabel('Password', { exact: true }).fill(adminPassword);
    await adminPage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(adminPage.getByRole('heading', { name: 'The inventory.' })).toBeVisible();
    await expect(adminPage.getByText('1 copy', { exact: true })).toBeVisible();
    await adminPage.goto('/admin/orders');
    await expect(adminPage.getByText('Order #1003', { exact: true })).toBeVisible();
    await adminPage.getByLabel('Search orders').fill('1003');
    await expect(adminPage.getByText('Order #1003', { exact: true })).toBeVisible();

    // Server-paginated catalog filtering & sold-out behavior
    await page.goto('/books');
    await expect(page.locator('.book-card')).toHaveCount(12);
    await page.getByRole('button', { name: 'Page 2' }).click();
    await expect(page).toHaveURL(/page=2/);
    await page.getByRole('button', { name: 'Science', exact: true }).click();
    await expect(page).not.toHaveURL(/page=2/);
    await expect(page.locator('.book-card')).toHaveCount(6);
    await page.getByRole('checkbox').click();
    await expect(page.locator('.book-card')).toHaveCount(5);

    await page.goto('/books/22');
    await expect(page.getByRole('button', { name: 'Order now' })).toBeDisabled();

    expect(errors).toEqual([]);
  } finally {
    await customerContext.close();
    await adminContext.close();
  }
});

test('admin CRUD, receipt survival, deep links, desktop and 390px mobile layouts', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('admin@folio.demo');
  await page.getByLabel('Password', { exact: true }).fill(adminPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The inventory.' })).toBeVisible();

  // Deep link reload on /admin/books keeps session & data
  await page.reload();
  await expect(page.getByRole('heading', { name: 'The inventory.' })).toBeVisible();

  // Admin header actions align flush with the right edge of the content column
  const headerRight = await page.locator('.nav-actions').boundingBox();
  const contentRight = await page.locator('main.container').boundingBox();
  expect(Math.abs((headerRight.x + headerRight.width) - (contentRight.x + contentRight.width))).toBeLessThanOrEqual(2);

  // Account dropdown closes on outside click and Escape
  await page.getByLabel('Account menu').click();
  await expect(page.getByText('admin@folio.demo')).toBeVisible();
  await page.getByRole('heading', { name: 'The inventory.' }).click();
  await expect(page.getByText('admin@folio.demo')).toBeHidden();
  await page.getByLabel('Account menu').click();
  await expect(page.getByText('admin@folio.demo')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('admin@folio.demo')).toBeHidden();

  await page.getByRole('button', { name: 'Add book' }).click();
  await page.getByLabel('Book title').fill('A Test Book');
  await page.getByLabel('Author', { exact: true }).fill('A Reader');
  await page.getByLabel('Price (PKR)').fill('900');
  await page.getByLabel('Stock', { exact: true }).fill('4');
  await page.getByRole('button', { name: 'Save book' }).click();
  await expect(page.getByRole('link', { name: 'A Test Book', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Edit A Test Book' }).click();
  await page.getByLabel('Stock', { exact: true }).fill('0');
  await page.getByRole('button', { name: 'Save book' }).click();
  await page.getByRole('button', { name: 'Remove A Test Book' }).click();
  await page.getByRole('button', { name: 'Remove book', exact: true }).click();
  await expect(page.getByRole('link', { name: 'A Test Book', exact: true })).toHaveCount(0);

  // Mobile overflow check across routes
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['/', '/books', '/books/1', '/admin/books', '/admin/orders']) {
    await page.goto(route);
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Popular books' })).toBeVisible();
  await page.screenshot({ path: 'tests/mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: 'tests/desktop.png', fullPage: true });
});

test('search keyboard, editor slides, registration, and account isolation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Popular books' })).toBeVisible();
  await page.getByRole('button', { name: 'Next editor pick' }).click();
  await expect(page.getByRole('link', { name: 'Explore book' })).toHaveAttribute('href', '/books/2');
  await page.getByRole('button', { name: 'Next editor pick' }).click();
  await expect(page.getByRole('link', { name: 'Explore book' })).toHaveAttribute('href', '/books/19');

  await page.keyboard.press('/');
  await page.getByRole('textbox', { name: 'Search books or authors' }).fill('Matt Haig');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/books\/1/);

  await page.goto('/register');
  await page.getByLabel('Your name').fill('New Reader');
  await page.getByLabel('Email address').fill('new.reader.e2e@example.com');
  await page.getByLabel('Password', { exact: true }).fill('testpass1234');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page).toHaveURL('/');

  await page.goto('/orders');
  await expect(page.getByRole('heading', { name: 'Your story is still unfolding.' })).toBeVisible();

  await page.goto('/books');
  await expect(page.locator('.book-card')).toHaveCount(12);
  expect(
    await page.locator('.book-stage img').evaluateAll((imgs) => imgs.every((i) => i.complete && i.naturalWidth > 0))
  ).toBe(true);
});

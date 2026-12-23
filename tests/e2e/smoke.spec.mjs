/**
 * Ready-to-run Playwright E2E smoke suite for VektorFunnel.
 * Note: Chromium is not pre-installed in the AI Studio preview container;
 * run locally with:
 *   npm i -D @playwright/test && npx playwright install chromium
 *   APP_URL=http://localhost:3000 npx playwright test tests/e2e/smoke.spec.mjs
 */
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.APP_URL || 'http://localhost:3000';

test.describe('VektorFunnel E2E Smoke', () => {
  test('loads workspace cleanly without runtime errors and shows Componentes sidebar', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await expect(page.getByText('VektorFunnel').first()).toBeVisible();
    await expect(page.getByText('Componentes')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('renders mobile-safe fallback on invalid share token without exposing workspace chrome', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/?share=vfs_invalid_token_for_e2e_check_00000000`, {
      waitUntil: 'networkidle',
    });
    await expect(page.getByText('Componentes')).toHaveCount(0);
    await expect(page.locator('body')).toContainText(/não existe|indisponível|removido/i);
  });
});

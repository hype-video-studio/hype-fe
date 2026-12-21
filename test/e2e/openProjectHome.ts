import type { Page } from '@playwright/test';

// Nuxt fetches recent projects on the server for a direct visit to /.
// Navigate in the browser so Playwright can supply the signed-in library.
export async function openProjectHome(page: Page) {
  await page.route(
    '**/api/recent**',
    (route) =>
      route.fulfill({ json: { kind: 'ready', items: [], hasMore: false } }),
    { times: 1 }
  );
  await page.goto('/발표', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'Hype 홈' }).click();
}

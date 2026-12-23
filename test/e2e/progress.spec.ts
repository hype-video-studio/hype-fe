import { test, expect, type Page } from '@playwright/test';

async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

test('recent Hypes survive a failed refresh and stop polling after completion', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000002';
  let reads = 0;
  await page.route('**/studio/video/thumbnail', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"/>'
    })
  );
  await page.route('**/api/recent**', (route) => {
    reads++;
    return route.fulfill({
      json:
        reads === 2
          ? { kind: 'error' }
          : {
              kind: 'ready',
              hasMore: false,
              hasPendingVideo: reads === 1,
              items:
                reads === 1
                  ? []
                  : [
                      {
                        id,
                        title: '저녁의 경주',
                        coverCutIndex: null,
                        status: 'COMPLETE'
                      }
                    ]
            }
    });
  });
  await page.clock.install();
  await page.goto('/발표', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'Hype 홈' }).click();
  await expect.poll(() => reads).toBe(1);
  const recent = page.getByRole('link', { name: /저녁의 경주/ });
  await expect(recent).toHaveCount(0);
  await setHidden(page, true);
  await page.clock.fastForward(15000);
  expect(reads).toBe(1);
  await setHidden(page, false);
  await expect.poll(() => reads).toBe(2);
  await expect(recent).toHaveCount(0);
  await page.clock.fastForward(11000);
  await expect.poll(() => reads).toBe(3);
  await expect(recent).toHaveText('저녁의 경주');
  const image = recent.locator('img[src$="/video/thumbnail"]');
  await image.scrollIntoViewIfNeeded();
  await expect(image).toHaveJSProperty('naturalWidth', 640);
  await page.clock.fastForward(30000);
  expect(reads).toBe(3);
});

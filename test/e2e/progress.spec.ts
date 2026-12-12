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
  await page.route('**/api/recent?*', (route) => {
    reads++;
    return route.fulfill({
      json:
        reads === 2
          ? { kind: 'error' }
          : {
              kind: 'ready',
              hasMore: false,
              items: [
                {
                  id,
                  title: '저녁의 경주',
                  coverCutIndex: null,
                  status: reads === 1 ? 'VIDEO_PENDING' : 'COMPLETE'
                }
              ]
            }
    });
  });
  await page.clock.install();
  await page.goto('/edit', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'Hype 홈' }).click();
  const recent = page.getByRole('link', { name: /저녁의 경주/ });
  await expect(recent).toContainText('영상 생성 중');
  await setHidden(page, true);
  await page.clock.fastForward(15000);
  expect(reads).toBe(1);
  await setHidden(page, false);
  await expect.poll(() => reads).toBe(2);
  await expect(recent).toContainText('영상 생성 중');
  await page.clock.fastForward(11000);
  await expect(recent).toContainText('영상 완성');
  await page.clock.fastForward(30000);
  expect(reads).toBe(3);
});

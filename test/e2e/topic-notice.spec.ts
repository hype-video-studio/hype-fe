import { expect, test, type Page } from '@playwright/test';
import type { StudioView } from '../../shared/studio';
import { IDEA_KINDS } from '../../shared/types/idea';

const prompt = '서울 맛집';
const notice = {
  error:
    '지금은 여행지 영상만 만들 수 있어요. 개별 맛집이나 식당 추천은 지원하지 않아요.',
  suggestion: '서울 먹거리 골목'
};
const suggestionLabel = '‘서울 먹거리 골목’으로 바꾸기';

async function mockWorkspace(
  page: Page,
  start: { id: string } | typeof notice,
  workspace?: { view: StudioView; ideas: object[]; savedNotice: typeof notice }
) {
  const writes: Array<{ path: string; method: string; prompt?: string }> = [];
  await page.route('**/*', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
      if (method === 'POST' && path === '/api/start') {
        writes.push({ path, method, prompt: request.postDataJSON().prompt });
        return route.fulfill({ json: start });
      }
      writes.push({ path, method });
      return route.abort();
    }
    if (path === '/api/auth/me')
      return route.fulfill({ json: { email: 'test@example.invalid' } });
    if (path === '/api/workspace' && workspace)
      return route.fulfill({ json: workspace });
    return route.continue();
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  return writes;
}

test('topic rejection keeps the home draft and lets the user edit it', async ({
  page
}) => {
  const writes = await mockWorkspace(page, notice);
  const field = page.getByRole('textbox', { name: '영상 주제' });
  const submit = page.getByRole('button', { name: '아이디어 발굴하기' });
  const alert = page.getByRole('alert');
  const suggestion = page.getByRole('button', { name: suggestionLabel });

  await field.fill(prompt);
  await submit.click();
  await expect(alert).toHaveCount(1);
  await expect(alert).toHaveText(notice.error);
  await expect(field).toHaveValue(prompt);
  await expect(field).toBeFocused();

  await suggestion.click();
  await expect(field).toHaveValue(notice.suggestion);
  await expect(field).toBeFocused();
  await expect(alert).toHaveCount(0);
  await expect(submit).toBeEnabled();
  expect(writes).toEqual([{ path: '/api/start', method: 'POST', prompt }]);

  await field.fill(prompt);
  await submit.click();
  await expect(alert).toHaveText(notice.error);
  await field.fill(prompt + ' 골목');
  await expect(alert).toHaveCount(0);
  await expect(suggestion).toHaveCount(0);
  await expect(field).toHaveValue(prompt + ' 골목');
  expect(writes).toHaveLength(2);
});

test('a saved topic notice keeps the original plans when revision is canceled', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const view: StudioView = {
    prompt,
    localMode: true,
    status: null,
    selection: null,
    script: null,
    scriptRevision: null,
    scriptEditable: false,
    videoPlan: null,
    readyAssets: 0,
    totalAssets: 0,
    uploadedAudio: false,
    errorCode: null
  };
  const choices = ['광장시장', '통인시장', '망원시장', '남대문시장'];
  const ideas = IDEA_KINDS.map((kind, i) => ({
    kind,
    title: ['시장 산책', '오래된 골목', '서울의 야시장'][i],
    hook: '서울의 시장을 걸어요.',
    itinerary: choices,
    treatment: {
      style: '여행',
      transition: '낮부터 밤까지',
      reason: '시장 풍경',
      choices,
      photos: {},
      placeholders: true
    }
  }));
  const writes = await mockWorkspace(
    page,
    { id: '00000000-0000-4000-8000-000000000013' },
    { view, ideas, savedNotice: notice }
  );
  await page.getByRole('textbox', { name: '영상 주제' }).fill(prompt);
  await page.locator('main').evaluate((main) => main.scrollTo(0, 52));
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  const cards = page
    .getByRole('list', { name: '기획안 비교' })
    .getByRole('listitem');
  await expect(cards).toHaveCount(ideas.length);
  await expect(page.locator('main')).toHaveJSProperty('scrollTop', 0);
  await expect(page.getByRole('heading', { name: prompt })).toBeInViewport({
    ratio: 1
  });
  for (const [index, idea] of ideas.entries())
    await expect(cards.nth(index)).toContainText(idea.title);
  await expect(page.getByRole('alert')).toHaveText(notice.error);
  for (const card of await cards.all())
    await expect(
      card.getByRole('button', { name: '선택', exact: true })
    ).toBeDisabled();
  await expect(page.getByRole('group', { name: '영상 음악' })).toHaveCount(0);

  const revise = page.getByRole('button', { name: '주제 수정', exact: true });
  const dialog = page.getByRole('dialog', { name: '이 작업의 주제 수정' });
  const field = dialog.getByRole('textbox', { name: '수정할 영상 주제' });
  await revise.click();
  await expect(field).toHaveValue(prompt);
  await expect(dialog.getByRole('alert')).toHaveText(notice.error);
  await dialog.getByRole('button', { name: suggestionLabel }).click();
  await expect(field).toHaveValue(notice.suggestion);
  await dialog.getByRole('button', { name: '취소' }).click();
  await expect(dialog).toHaveCount(0);
  for (const [index, idea] of ideas.entries())
    await expect(cards.nth(index)).toContainText(idea.title);
  await revise.click();
  await expect(field).toHaveValue(prompt);
  expect(writes).toEqual([{ path: '/api/start', method: 'POST', prompt }]);
});

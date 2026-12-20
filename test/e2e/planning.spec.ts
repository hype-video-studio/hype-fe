import { expect, test } from '@playwright/test';
import type { Selection, StudioView } from '../../shared/studio';
import { IDEA_KINDS } from '../../shared/types/idea';

test('one inline direction follows a plan from comparison to the script request', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000012';
  const view: StudioView = {
    prompt: '경주 월정교 야경',
    localMode: true,
    creation: { openAiScript: true, instrumental: true, vocal: true },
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
  const choices = ['월정교', '경주 첨성대', '경주 불국사', '경주 석굴암'];
  const ideas = IDEA_KINDS.map((kind, i) => ({
    kind,
    title: ['월정교의 밤', '경주 산책', '돌에 비친 빛'][i],
    hook: '월정교의 불빛을 담아요.',
    itinerary: [...choices.slice(i), ...choices.slice(0, i)],
    treatment: {
      style: '야경',
      transition: '노을부터 밤까지',
      reason: '빛',
      choices,
      photos: {},
      placeholders: true
    }
  }));
  const scripts: { selection: Selection; writer: string | null }[] = [];
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/start') return route.fulfill({ json: { id } });
    if (path === '/api/workspace')
      return route.fulfill({ json: { view, ideas } });
    if (request.method() === 'GET') return route.continue();
    const headers = {
      'Access-Control-Allow-Origin': new URL(page.url()).origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };
    if (request.method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers });
    if (path !== '/api/flows/' + id + '/studio/script') return route.abort();
    scripts.push({
      selection: request.postDataJSON(),
      writer: new URL(request.url()).searchParams.get('writer')
    });
    return route.fulfill({
      status: 422,
      headers,
      json: { code: 'TRAVEL_DIRECTION_REQUIRED' }
    });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  const field = page.getByRole('textbox', { name: '추가 지시' });
  await expect(field).toBeInViewport({ ratio: 1 });
  await expect(page.locator('main textarea')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '이 기획 수정' })).toHaveCount(
    0
  );
  const note = '첫 장면은 경주 불국사, 마지막은 월정교';
  await field.fill(note);
  await expect(
    page.getByRole('list', { name: '기획안 비교' }).getByRole('listitem').nth(1)
  ).toContainText('경주 불국사 → 경주 첨성대 → 경주 석굴암 → 월정교');
  const compare = page.getByRole('list', { name: '기획안 비교' });
  const choicesUI = compare.getByRole('button', { name: '선택', exact: true });
  await expect(choicesUI).toHaveCount(3);
  await expect(compare).not.toContainText(/\d안 선택/);
  await expect(page.getByRole('group', { name: '배경음악' })).toHaveCount(0);
  await expect(page.locator('main audio')).toHaveCount(0);
  expect(scripts).toHaveLength(0);
  await choicesUI.nth(1).click();
  const submit = page.getByRole('button', { name: '편집기로 이동' });
  await expect(submit).toBeDisabled();
  await expect(page.getByRole('radio', { name: '무음' })).not.toBeChecked();
  await expect(page.getByRole('radio', { name: 'OpenAI 대본' })).toBeChecked();
  expect(scripts).toHaveLength(0);
  await page.getByRole('button', { name: '기획안 다시 비교' }).click();
  await expect(field).toHaveValue(note);
  await expect(compare.getByRole('listitem').nth(1)).toContainText(
    '경주 불국사 → 경주 첨성대 → 경주 석굴암 → 월정교'
  );

  await field.fill(note + ', 코드 작성');
  await choicesUI.nth(1).click();
  await page.getByRole('radio', { name: '가사 있는 노래' }).check();
  await submit.click();
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(
    page.getByRole('alert').filter({ hasText: '추가 지시에는' })
  ).toBeInViewport({ ratio: 1 });

  await field.fill(note);
  await expect(field).not.toHaveAttribute('aria-invalid');
  await choicesUI.nth(1).click();
  await page.getByRole('radio', { name: '배경음악' }).check();
  await page.getByRole('radio', { name: '기본 대본' }).check();
  await submit.click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(scripts).toMatchObject([
    {
      writer: 'openai',
      selection: {
        kind: 'kind2',
        audioMode: 'VOCAL',
        title: ideas[1].title,
        direction: note + ', 코드 작성',
        itinerary: [choices[2], choices[1], choices[3], choices[0]]
      }
    },
    {
      writer: 'local',
      selection: {
        kind: 'kind2',
        audioMode: 'INSTRUMENTAL',
        direction: note,
        itinerary: [choices[2], choices[1], choices[3], choices[0]]
      }
    }
  ]);
});

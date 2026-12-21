import { openProjectHome } from './openProjectHome';
import { test, expect } from '@playwright/test';
import type { StudioView } from '../../shared/studio';

test('storyboard edits stay in this tab until explicitly saved', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000001';
  const view: StudioView = {
    prompt: '경주 여행',
    status: 'REVIEW',
    selection: {
      ideaId: 'idea-1',
      title: '경주',
      hook: '경주 여행',
      audioMode: 'SILENT'
    },
    scriptRevision: 'first',
    scriptEditable: true,
    videoPlan: null,
    readyAssets: 0,
    totalAssets: 0,
    uploadedAudio: false,
    errorCode: null,
    script: {
      title: '경주',
      musicStyle: null,
      cuts: ['불국사', '첨성대'].map((place, index) => ({
        title: place,
        place,
        scene: place + '의 아침',
        motion: '천천히 다가가기',
        photo: null,
        lyric: null,
        continuePrevious: false,
        startSecond: index ? 8 : 0,
        endSecond: index ? 30 : 8
      }))
    }
  };
  const writes: string[] = [];
  await page.route('**/api/start', (route) => route.fulfill({ json: { id } }));
  await page.route('**/api/workspace?*', (route) =>
    route.fulfill({ json: { view } })
  );
  await page.route('**/api/flows/' + id + '/studio/**', (route) => {
    const request = route.request();
    const headers = {
      'Access-Control-Allow-Origin': new URL(page.url()).origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };
    if (request.method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers });
    if (request.method() === 'GET' && request.url().endsWith('/audio-edit'))
      return route.fulfill({
        headers,
        json: {
          media: [],
          arrangement: { revision: 0, clips: [], keepOriginal: true }
        }
      });
    writes.push(request.method() + ' ' + new URL(request.url()).pathname);
    if (request.method() === 'PUT' && request.url().endsWith('/script')) {
      view.script!.cuts[1].scene = request.postDataJSON().cuts[1].scene;
      view.scriptRevision = 'second';
      return route.fulfill({ headers, json: view });
    }
    return route.fulfill({ status: 400, headers });
  });

  const edit = page.getByRole('button', { name: '컷 2 수정' });
  const scene = page.getByRole('textbox', { name: '장면 설명', exact: true });
  const time = page.getByLabel('타임라인 재생 위치');
  const visit = async () => {
    await openProjectHome(page);
    await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
    await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
    await expect(
      page.getByRole('button', { name: '음악', exact: true })
    ).toBeVisible();
  };
  await visit();
  await edit.click();
  await expect(time).toHaveValue('8');
  await scene.fill('새벽의 첨성대');
  await scene.press('ArrowLeft');
  await scene.press('Space');
  await expect(scene).toHaveValue('새벽의 첨성 대');
  await expect(time).toHaveValue('8');
  await scene.fill('다시 찾은 첨성대');
  await visit();
  await expect(scene).toHaveValue('다시 찾은 첨성대');
  await scene.dispatchEvent('keydown', {
    key: 's',
    ctrlKey: true,
    isComposing: true
  });
  expect(writes).toEqual([]);
  await scene.press('Control+s');
  await expect(edit).toBeEnabled();
  expect(writes).toEqual(['PUT /api/flows/' + id + '/studio/script']);
  expect(view.script!.cuts[1].scene).toBe('다시 찾은 첨성대');
  const lane = page.getByRole('region', { name: '대본 순서 편집' });
  const first = lane.getByRole('list').getByRole('button').first();
  await first.press('Alt+ArrowRight');
  await expect(time).toHaveValue('22');
  await first.click();
  await expect(time).toHaveValue('0');
  await visit();
  await expect(first).toHaveAttribute('aria-label', /첨성대/);
  await lane.getByRole('button', { name: '취소' }).click();
  await expect(first).toHaveAttribute('aria-label', /불국사/);
  expect(writes).toHaveLength(1);
});

import { expect, test } from '@playwright/test';
import type { Selection, StudioView, Script } from '../../shared/studio';
import { IDEA_KINDS } from '../../shared/types/idea';

test('one selection opens the editor and only a confirmed place change writes a script', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000513';
  const endpoint = '/api/flows/' + id + '/studio';
  const places = ['월정교', '경주 첨성대', '경주 계림', '경주 교촌마을'];
  const ideas = IDEA_KINDS.map((kind, i) => ({
    kind,
    title: ['경주의 달빛', '경주를 걷다', '경주의 오후'][i],
    hook: '월정교의 달빛',
    itinerary: places,
    treatment: {
      style: '야경',
      transition: '푸른 밤',
      reason: '야경',
      choices: places,
      photos: {},
      placeholders: true
    }
  }));
  const view: StudioView = {
    prompt: '경주 여행',
    localMode: true,
    creation: { openAiScript: false, instrumental: true, vocal: false },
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
  const creates: Selection[] = [];
  const updates: Script[] = [];
  const unexpected: string[] = [];
  let photoPhase: StudioView['errorCode'] = 'PHOTO_LOOKUP';
  const photoRetries: unknown[] = [];
  const candidates = Promise.withResolvers<void>();
  let choiceReads = 0;
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const { pathname, searchParams } = new URL(req.url());
    const method = req.method();
    const headers = {
      'Access-Control-Allow-Origin': new URL(page.url()).origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };
    const json = (json: unknown) => route.fulfill({ headers, json });
    if (method === 'OPTIONS') return route.fulfill({ headers, status: 204 });
    if (pathname === '/api/start') return json({ id });
    if (pathname === '/api/workspace')
      return json({ view, ideas: view.selection ? null : ideas });
    if (pathname === endpoint + '/script' && method === 'POST') {
      expect(searchParams.get('writer')).toBe('local');
      const input = req.postDataJSON() as Selection;
      creates.push(input);
      view.selection = input;
      view.status = 'SCRIPT_PENDING';
      view.errorCode = photoPhase;
      view.scriptRevision = 'initial';
      view.videoRevision = 'video-initial';
      view.localPhotoVideo = true;
      view.script = {
        title: input.title,
        musicStyle: null,
        cuts: places.map((place, i) => ({
          place,
          title: place,
          scene: place + '의 야경',
          motion: '천천히',
          startSecond: [0, 6, 14, 22][i],
          endSecond: [6, 14, 22, 30][i],
          photo: null,
          lyric: null,
          continuePrevious: false
        }))
      };
      return json(view);
    }
    if (pathname === endpoint && method === 'GET') {
      view.errorCode = photoPhase;
      if (photoPhase === 'PHOTO_UNVERIFIED') {
        view.status = 'REVIEW';
        view.scriptEditable = true;
      }
      return json(view);
    }
    if (pathname === endpoint + '/photos/retry' && method === 'POST') {
      photoRetries.push(req.postDataJSON());
      return json(view);
    }
    if (pathname === endpoint + '/photos/0/choices' && method === 'GET') {
      choiceReads++;
      await candidates.promise;
      return json([
        {
          id: 'place',
          photo: {
            url: 'https://tong.visitkorea.or.kr/test.jpg',
            credit: '한국관광공사',
            license: '공공누리 제1유형',
            sourceUrl: 'https://tong.visitkorea.or.kr/test.jpg'
          }
        },
        { id: 'text', photo: view.script!.cuts[0].photo }
      ]);
    }
    if (pathname.startsWith(endpoint + '/photos/') && method === 'GET') {
      return route.fulfill({
        headers,
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="45"><rect width="80" height="45" /></svg>'
      });
    }
    if (pathname === endpoint + '/wan/status' && method === 'GET')
      return json({ latest: null });
    if (pathname === endpoint + '/audio-edit' && method === 'GET')
      return json({
        media: [],
        arrangement: { revision: 0, keepOriginal: true, clips: [] }
      });
    if (pathname === endpoint + '/places' && method === 'GET') {
      const q = searchParams.get('q');
      if (!q)
        return json(
          places.map((name) => ({ name, area: '경주', photoId: null }))
        );
      return json(
        q === '영도'
          ? [{ name: '영도대교', area: '부산광역시 영도구', photoId: null }]
          : []
      );
    }
    if (pathname === endpoint + '/script' && method === 'PUT') {
      const edited = req.postDataJSON();
      expect(edited.revision).toBe('initial');
      updates.push(edited);
      view.script!.cuts.forEach((cut, i) => Object.assign(cut, edited.cuts[i]));
      view.scriptRevision = 'saved';
      return json(view);
    }
    if (method === 'GET' && !pathname.startsWith(endpoint))
      return route.continue();
    unexpected.push(method + ' ' + pathname);
    return route.abort();
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  await page
    .getByRole('textbox', { name: '추가 지시' })
    .fill('첫 장면은 천천히');
  const cards = page.getByRole('list', { name: '기획안 비교' });
  await cards.getByRole('button', { name: '선택', exact: true }).last().click();
  const next = page.getByRole('button', { name: '편집기로 이동' });
  await expect(next).toBeDisabled();
  await expect(page.getByText(/OpenAI 대본을 사용할 수 없어/)).toBeVisible();
  await expect(
    page.getByRole('radio', { name: '가사 있는 노래' })
  ).toBeDisabled();
  await page.getByRole('radio', { name: '무음' }).check();
  await next.click();
  await expect(page).toHaveURL(new RegExp('/edit\\?flow=' + id));
  const progress = page.getByRole('progressbar', { name: '대본과 사진 준비' });
  await expect(progress).toHaveAttribute(
    'aria-valuetext',
    /실제 장소 사진 검색 중/
  );
  photoPhase = 'IMAGE_SUBMITTING';
  await expect(progress).toHaveAttribute('aria-valuetext', /AI 이미지 생성 중/);
  photoPhase = 'PHOTO_UNVERIFIED';
  await expect(
    page.getByRole('button', { name: '이미지 다시 준비' })
  ).toBeDisabled();
  await expect(page.getByText(/등록되지 않은 장소가 있어요/)).toBeVisible();

  const open = page.getByRole('button', { name: '컷 1 장소 교체' });
  await open.click();
  expect(creates).toMatchObject([
    { kind: 'kind3', direction: '첫 장면은 천천히', audioMode: 'SILENT' }
  ]);
  const dialog = page.getByRole('dialog');
  const field = dialog.getByRole('textbox', {
    name: '장소 검색 또는 직접 입력'
  });
  await field.fill('우리 동네 한옥길');
  await expect(dialog.getByText(/검색 결과가 없어요/)).toBeVisible();
  await dialog.getByRole('button', { name: /직접 사용/ }).click();
  await expect(dialog.getByRole('status')).toContainText(
    '우리 동네 한옥길 · 저장 후 등록 여부 확인'
  );
  await dialog.getByRole('button', { name: '취소', exact: true }).click();
  expect(updates).toEqual([]);
  await open.click();
  await field.fill('영도');
  await dialog.getByRole('button', { name: /영도대교/ }).click();
  await dialog.getByRole('button', { name: /2컷/ }).click();
  await field.fill('나만 아는 언덕');
  await field.press('Enter');
  await dialog.getByRole('button', { name: '되돌리기' }).click();
  await field.fill('우리 동네 한옥길');
  await dialog.getByRole('button', { name: /직접 사용/ }).click();
  expect(updates).toEqual([]);
  await dialog.getByRole('button', { name: '변경 저장' }).click();
  await expect(dialog).toHaveCount(0);
  expect(updates).toHaveLength(1);
  expect(updates[0].cuts.map((c) => c.place)).toEqual([
    '영도대교',
    '우리 동네 한옥길',
    ...places.slice(2)
  ]);
  expect(updates[0].cuts[0].scene).toBe('영도대교의 야경');
  await expect(
    page.getByRole('list', { name: '전체 영상 대본' })
  ).toContainText('우리 동네 한옥길');
  photoPhase = null;
  view.errorCode = null;
  view.script!.cuts.forEach((cut, i) => {
    cut.photo = {
      url: i === 0 ? 'urn:hype:card:old' : 'urn:hype:reference:' + i,
      credit: i === 1 ? 'OpenAI' : '제공자',
      origin: i === 1 ? 'AI' : null,
      license: '',
      sourceUrl: null
    };
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  const retryOldCards = page.getByRole('button', {
    name: '글자 카드 대신 사진 찾기'
  });
  await expect(retryOldCards).toBeVisible();
  await page.getByRole('button', { name: '자막 설정' }).click();
  const captions = page.getByRole('list', { name: '기본 자막 목록' });
  await captions.getByRole('button', { name: /영도대교/ }).click();
  const title = page.getByRole('textbox', { name: '컷 제목 · 기본 자막' });
  await expect(title).toBeFocused();
  await title.fill('다리 위의 별빛');
  const viewer = page.locator('[data-pane="viewer"]');
  await expect(viewer.getByText('다리 위의 별빛')).toBeVisible();
  await expect(
    page.getByRole('button', { name: '영상 생성', exact: true })
  ).toBeDisabled();
  await title.press('Escape');
  await expect(viewer.getByText('다리 위의 별빛')).toHaveCount(0);
  await expect(captions).toContainText('영도대교');
  expect(updates).toHaveLength(1);
  expect(choiceReads).toBe(0);
  await page.getByRole('button', { name: '컷 1 사진 후보 보기' }).click();
  const finding = page
    .getByRole('status')
    .filter({ hasText: '사진 후보를 찾고 있어요.' });
  await expect(finding.locator('svg')).toHaveClass(/animate-spin/);
  candidates.resolve();
  const choices = page.getByRole('list', { name: '사진 후보' });
  await expect(
    choices.getByRole('button', { name: '이 사진 사용' })
  ).toBeEnabled();
  await expect(choices.getByRole('button', { name: '사용 중' })).toBeDisabled();
  await expect(finding).toHaveCount(0);
  await page.getByRole('button', { name: '컷 1 사진 후보 닫기' }).click();
  expect(choiceReads).toBe(1);
  expect(photoRetries).toEqual([]);
  await retryOldCards.click();
  await expect
    .poll(() => photoRetries)
    .toEqual([{ revision: 'saved', includeCards: true }]);
  expect(unexpected).toEqual([]);
});

import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { describe, expect, it } from 'vitest';
import StudioPhotoChoices from '~/components/editor/storyboard/StudioPhotoChoices.vue';
import StudioScript from '~/components/editor/storyboard/StudioScript.vue';
import type { Script } from '#shared/studio';
import {
  restoreStoryboard,
  serializeStoryboard,
  recoverScript,
  storyboardPositions
} from '#shared/storyboard';

const script: Script = {
  title: '경주 여행',
  musicStyle: null,
  cuts: ['월정교', '첨성대'].map((place, index) => ({
    title: place,
    place,
    scene: '장소의 전경',
    motion: 'Slow approach',
    lyric: null,
    photo: {
      url: 'https://example.test/' + index,
      sourceUrl: 'https://example.test',
      license: 'CC0',
      credit: '출처'
    },
    startSecond: index * 15,
    endSecond: (index + 1) * 15,
    continuePrevious: false
  }))
};
const props = {
  script,
  active: 0,
  revision: 'revision',
  draft: null,
  editable: true,
  preparing: false,
  saving: false,
  error: '',
  lyrics: false,
  music: false,
  optionsUrl: '/studio',
  photoSource: (index: number) => '/studio/photos/' + index,
  onPhotoError: () => undefined,
  onSelect: () => undefined,
  onEdit: () => undefined,
  onSave: async () => undefined,
  onUploadPhoto: async () => null,
  onChoosePhoto: async () => true
};

describe('storyboard session recovery', () => {
  const revision = 'current';
  it('keeps edits but always takes photo and duration from the latest script', () => {
    const raw = serializeStoryboard(script, revision, {
      kind: 'cut',
      revision,
      values: { ...script.cuts[1], scene: '경주의 밤' }
    })!;
    expect(raw).not.toContain('example.test');
    const altered = JSON.parse(raw);
    altered.values.endSecond = 19;
    altered.values.photo = null;
    expect(
      restoreStoryboard(script, revision, JSON.stringify(altered))
    ).toEqual({
      kind: 'cut',
      revision,
      values: { ...script.cuts[1], scene: '경주의 밤' }
    });
    expect(restoreStoryboard(script, 'another', raw)).toBeNull();
    altered.values.startSecond = 1;
    expect(
      restoreStoryboard(script, revision, JSON.stringify(altered))
    ).toBeNull();
  });

  it('only persists actual changes including temporarily empty fields', () => {
    expect(
      serializeStoryboard(script, revision, {
        kind: 'cut',
        revision,
        values: { ...script.cuts[0] }
      })
    ).toBeNull();
    const details = {
      kind: 'details' as const,
      revision,
      values: { title: '', musicStyle: null }
    };
    const raw = serializeStoryboard(script, revision, details)!;
    expect(restoreStoryboard(script, revision, raw)).toEqual(details);
    expect(serializeStoryboard(script, revision, null)).toBeNull();
  });

  it('restores a permutation of this script only', () => {
    const order = { kind: 'order' as const, order: [1, 0] };
    expect(
      restoreStoryboard(
        script,
        revision,
        serializeStoryboard(script, revision, order)!
      )
    ).toEqual(order);
    for (const order of [
      [0],
      [1, 1],
      [-1, 1],
      [0, 2],
      [0, 0.5],
      ['1', 0],
      null
    ]) {
      expect(
        restoreStoryboard(
          script,
          revision,
          JSON.stringify({ kind: 'order', revision, order })
        )
      ).toBeNull();
    }
  });

  it('maps each cut to the reordered playback clock even with uneven durations', () => {
    const cuts = [
      { ...script.cuts[0], endSecond: 6 },
      { ...script.cuts[1], startSecond: 6 }
    ];
    expect(storyboardPositions(cuts, [1, 0])).toEqual([
      { index: 1, start: 0, offset: 6 },
      { index: 0, start: 24, offset: -24 }
    ]);
  });
});

describe('studio script photos', async () => {
  it('offers on-demand generation only in the local photo panel with a cost notice', async () => {
    const settings = {
      url: '/studio/photos/0',
      revision: 'saved',
      saving: false,
      selectedUrl: undefined,
      onChoose: async () => true
    };
    const original = await renderToString(h(StudioPhotoChoices, settings));
    expect(original).not.toContain('OpenAI');
    const html = await renderToString(
      h(StudioPhotoChoices, { ...settings, local: true })
    );
    expect(html).toContain('사진 후보를 찾고 있어요.');
    expect(html).toContain('OpenAI로 이미지 생성');
    expect(html).toContain('API 비용이');
    expect(html).not.toContain('글자 카드');
  });

  it('labels a legacy card as an existing placeholder and keeps the photo replacement path', async () => {
    const html = await renderToString(
      h(StudioScript, {
        ...props,
        script: {
          ...script,
          cuts: script.cuts.map((cut) => ({
            ...cut,
            photo: {
              url: 'urn:hype:card:legacy',
              credit: 'Hype',
              license: '장면 카드',
              sourceUrl: null
            }
          }))
        }
      })
    );
    expect(html).toContain('alt="월정교 기존 글자 카드"');
    expect(html).toContain('컷 1 사진 후보 보기');
    expect(html).not.toContain('글자 카드 사용');
  });

  it('exposes a different thumbnail and photo selector for each cut', async () => {
    const html = await renderToString(h(StudioScript, { ...props }));
    expect(html).toContain('alt="월정교 참조 사진"');
    expect(html).toContain('src="/studio/photos/0"');
    expect(html).toContain('alt="첨성대 참조 사진"');
    expect(html).toContain('src="/studio/photos/1"');
    expect(html).toContain('aria-label="컷 1 사진 후보 보기"');
    expect(html).toContain('aria-label="컷 2 사진 후보 보기"');
  });

  it.each(['실제 장소 사진 검색 중', 'AI 이미지 생성 중'])(
    'keeps a pending cut spinner labeled %s and shows ready photos',
    async (photoStage) => {
      const html = await renderToString(
        h(StudioScript, {
          ...props,
          preparing: true,
          photoStage,
          script: {
            ...script,
            cuts: [script.cuts[0], { ...script.cuts[1], photo: null }]
          },
          photoSource: (index: number) =>
            index === 0 ? '/studio/photos/0' : null
        })
      );
      expect(html).toContain(`aria-label="${photoStage}"`);
      expect(html).toContain('animate-spin');
      expect(html).toContain('src="/studio/photos/0"');
      expect(html).not.toContain('사용 가능한 사진 없음');
    }
  );

  it('hides the old reference on the edited cut before its new place is saved', async () => {
    const html = await renderToString(
      h(StudioScript, {
        ...props,
        draft: {
          kind: 'cut',
          revision: 'revision',
          values: { ...script.cuts[1], place: '동궁과 월지' }
        }
      })
    );
    expect(html).toContain('저장 후 검색');
    expect(html).toContain('src="/studio/photos/0"');
    expect(html).not.toContain('src="/studio/photos/1"');
  });

  it('attaches upload inputs to individual cuts and labels references without public source links', async () => {
    const html = await renderToString(
      h(StudioScript, {
        ...props,
        script: {
          ...script,
          cuts: script.cuts.map((cut, index) => ({
            ...cut,
            photo: {
              url: 'urn:hype:reference:' + index,
              sourceUrl: null,
              origin: index === 0 ? 'UPLOAD' : 'AI',
              credit: index === 0 ? '사용자 제공' : 'OpenAI',
              license: index === 0 ? '직접 업로드' : 'AI 생성'
            }
          }))
        }
      })
    );
    expect(html).toContain('aria-label="컷 1 내 사진 올리기"');
    expect(html).toContain('aria-label="컷 2 내 사진 올리기"');
    expect(html).toContain('accept="image/jpeg,image/png"');
    expect(html).toContain('내 사진 · 직접 업로드');
    expect(html).toContain('AI 생성 이미지 · OpenAI');
    expect(html).not.toContain('href="urn:hype:reference:');
  });
});

it('rebases edits after a concurrent save without dropping unrelated fields', () => {
  const raw = serializeStoryboard(script, 'one', {
    kind: 'cut',
    revision: 'one',
    values: { ...script.cuts[0], scene: '새 문장' }
  })!;
  const latest = {
    ...script,
    title: '다른 제목',
    cuts: script.cuts.map((c) => ({ ...c, motion: '새 연출' }))
  };
  const result = recoverScript(latest, 'two', raw)!;
  expect(result.conflicts).toHaveLength(0);
  expect(result.draft.values).toMatchObject({
    motion: '새 연출',
    scene: '새 문장'
  });
  latest.cuts[0].scene = '겹친 문장';
  expect(recoverScript(latest, 'two', raw)?.conflicts).toEqual([
    { mine: '새 문장', latest: '겹친 문장', field: '장면 설명' }
  ]);
});

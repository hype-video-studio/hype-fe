import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { describe, expect, it } from 'vitest';
import StudioScript from '~/components/editor/StudioScript.vue';
import type { Script } from '#shared/studio';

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
  onChoosePhoto: async () => true
};

describe('studio script photos', async () => {
  it('exposes a different thumbnail and photo selector for each cut', async () => {
    const html = await renderToString(h(StudioScript, { ...props }));
    expect(html).toContain('alt="월정교 참조 사진"');
    expect(html).toContain('src="/studio/photos/0"');
    expect(html).toContain('alt="첨성대 참조 사진"');
    expect(html).toContain('src="/studio/photos/1"');
    expect(html).toContain('aria-label="컷 1 사진 후보 보기"');
    expect(html).toContain('aria-label="컷 2 사진 후보 보기"');
  });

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
        onUploadPhoto: async () => null,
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

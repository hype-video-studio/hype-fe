import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StudioScript } from '../src/features/flow/components/studio-script';
import type { Script } from '../src/features/flow/studio';

const script: Script = {
  title: '경주 여행',
  musicStyle: null,
  cuts: ['월정교', '첨성대'].map((place, index) => ({
    title: place,
    place,
    scene: '장소의 전경',
    motion: 'Slow approach',
    lyric: null,
    photo: { url: 'https://example.test/' + index, sourceUrl: 'https://example.test', license: 'CC0', credit: '출처' },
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

describe('studio script photos', () => {
  it('exposes a different thumbnail and photo selector for each cut', () => {
    const html = renderToStaticMarkup(<StudioScript {...props} />);
    expect(html).toContain('alt="월정교 참조 사진"');
    expect(html).toContain('src="/studio/photos/0"');
    expect(html).toContain('alt="첨성대 참조 사진"');
    expect(html).toContain('src="/studio/photos/1"');
    expect(html).toContain('aria-label="컷 1 사진 후보 보기"');
    expect(html).toContain('aria-label="컷 2 사진 후보 보기"');
  });

  it('hides the old reference on the edited cut before its new place is saved', () => {
    const html = renderToStaticMarkup(<StudioScript {...props} draft={{
      kind: 'cut',
      revision: 'revision',
      values: { ...script.cuts[1], place: '동궁과 월지' }
    }} />);
    expect(html).toContain('저장 후 검색');
    expect(html).toContain('src="/studio/photos/0"');
    expect(html).not.toContain('src="/studio/photos/1"');
  });
});

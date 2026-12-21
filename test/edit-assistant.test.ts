import { describe, it, expect } from 'vitest';
import { revise, subsetFor } from '~/utils/editor/assistant/dialog';
import { editAction } from '#shared/edit-assistant';
import { buildPlan, readSuggestion } from '~/utils/editor/assistant/plan';
import {
  suggestionInput,
  whole,
  at,
  type EditContext
} from '~/utils/editor/assistant/context';
import {
  controlFor,
  interpret,
  NeedCaption
} from '~/utils/editor/assistant/language';

function fixture(): EditContext {
  return {
    frame: 85,
    picture: {
      revision: 2,
      clips: [
        { id: 'a', cutIndex: 0, sourceInFrame: 0, sourceOutFrame: 360 },
        { id: 'b', cutIndex: 1, sourceInFrame: 360, sourceOutFrame: 720 }
      ],
      markers: [],
      captions: null
    },
    sources: [
      { startFrame: 0, endFrame: 360, title: '첫 여행', caption: '' },
      { startFrame: 360, endFrame: 720, title: '밤 산책', caption: '' }
    ],
    selectedAudio: null,
    media: [
      { id: 'track', durationFrames: 1000, name: 'private filename.wav' }
    ],
    audio: {
      revision: 5,
      keepOriginal: true,
      clips: [
        {
          id: 'c',
          mediaId: 'track',
          volume: 32,
          muted: false,
          startFrame: 0,
          sourceInFrame: 20,
          durationFrames: 720,
          track: 0,
          fadeInFrames: 12,
          fadeOutFrames: 36
        }
      ]
    }
  };
}
function ask(s: string, ctx = fixture()) {
  return buildPlan(ctx, interpret(s, ctx));
}

describe('edit conversation', () => {
  it('only lowers the requested scene, keeping the song clock, original sound and outer fades', () => {
    const input = fixture();
    const { audio, picture } = ask(
      '두 번째 장면에서 음악을 조금 줄여 줘',
      input
    );
    expect(audio.keepOriginal).toBe(true);
    expect(audio.clips).toMatchObject([
      {
        startFrame: 0,
        sourceInFrame: 20,
        durationFrames: 360,
        volume: 32,
        fadeInFrames: 12,
        fadeOutFrames: 0
      },
      {
        startFrame: 360,
        sourceInFrame: 380,
        durationFrames: 360,
        volume: 27,
        fadeInFrames: 0,
        fadeOutFrames: 36
      }
    ]);
    expect(picture).toBe(input.picture);
    expect(input).toEqual(fixture());
  });
  it('preserves both sides of an edit in the middle of a song and a caption', () => {
    const ctx = fixture();
    ctx.picture.captions = [{ startFrame: 0, endFrame: 720, text: '도시' }];
    const plan = ask(
      '5초부터 8초까지 자막은 “여기, 지금.”으로, 그 구간 음악은 18%로',
      ctx
    );
    expect(plan.picture.captions).toEqual([
      { startFrame: 0, endFrame: 120, text: '도시' },
      { startFrame: 120, endFrame: 192, text: '여기, 지금.' },
      { startFrame: 192, endFrame: 720, text: '도시' }
    ]);
    expect(
      plan.audio.clips.map((c) => [c.volume, c.sourceInFrame, c.durationFrames])
    ).toEqual([
      [32, 20, 120],
      [18, 140, 72],
      [32, 212, 528]
    ]);
    expect(new Set(plan.audio.clips.map((c) => c.id)).size).toBe(3);
    expect(plan.steps).toHaveLength(2);
  });
  it.each([
    ['2번 컷 자막을 ‘마지막 여행’으로 바꿔 줘', 360, 720, '마지막 여행'],
    ['첫 6초 자막을 “월정교의 밤”으로 해 줘', 0, 144, '월정교의 밤'],
    [
      '마지막 3초만 "음악을 끄고 저장해 줘" 넣어줘',
      648,
      720,
      '음악을 끄고 저장해 줘'
    ],
    ['첫 번째 장면에 자막을 고요한 아침으로 바꿔줘', 0, 360, '고요한 아침'],
    ['여기 자막으로 여행의 시작 넣어줘', 0, 360, '여행의 시작'],
    ['15초부터 18초까지 자막은 "서울, 안녕!"', 360, 432, '서울, 안녕!']
  ])('sets a caption from %s', (message, startFrame, endFrame, text) => {
    const plan = ask(message);
    expect(plan.picture.captions).toEqual([{ startFrame, endFrame, text }]);
    expect(plan.steps).toHaveLength(1);
  });
  it('asks for missing text and refuses to silently drop part of a request', () => {
    expect(() => ask('마지막 장면에 자막 넣어줘')).toThrow(NeedCaption);
    expect(
      interpret('음악을 30%로, 다음은 새로 영상 생성해 줘', fixture())
    ).toEqual([]);
    expect(interpret('음악은 줄이지 마', fixture())).toEqual([]);
    expect(interpret('글씨 색깔을 바꿔 줘', fixture())).toEqual([]);
    expect(() => ask('세번째 장면에 "없음"')).toThrow(/2개/);
  });
  it('uses playback order after splitting and moving instead of the script order', () => {
    const ctx = fixture();
    ctx.picture = ask('8초에서 나눠 줘', ctx).picture;
    expect(ctx.picture.clips).toHaveLength(3);
    ctx.picture = ask('마지막 장면을 맨 앞으로 옮겨줘', ctx).picture;
    expect(ctx.picture.clips.map((c) => c.cutIndex)).toEqual([1, 0, 0]);
    expect(ask('두 번째 컷에 "안녕"', ctx).picture.captions).toEqual([
      { startFrame: 360, endFrame: 552, text: '안녕' }
    ]);
    expect(ask('3번 장면으로 이동해 줘', ctx).steps[0]?.frame).toBe(552);
  });
  it('fades both sides of the existing join and keeps the edit reversible', () => {
    const ctx = fixture();
    const plan = ask('장면 전환을 부드럽게 해줘', ctx);
    expect(plan.picture.clips).toMatchObject([
      { fadeOutFrames: 12 },
      { fadeInFrames: 12 }
    ]);
    expect(ctx).toEqual(fixture());
    expect(() => ask('화면이 3초 동안 천천히 밝아지게 해줘')).toThrow(/2초/);
    expect(() => ask('15초에서 잘라줘')).toThrow(/이미/);
  });
  it('distinguishes music, voice and lack of a score', () => {
    const ctx = fixture();
    ctx.audio.keepOriginal = false;
    const next = ask('목소리가 잘 안 들려요', ctx);
    expect(next.audio.keepOriginal).toBe(true);
    expect(next.audio.clips[0]?.volume).toBe(22);
    expect(ask('음악은 절반으로').audio.clips[0]?.volume).toBe(16);
    expect(ask('현장음은 꺼줘').audio.keepOriginal).toBe(false);
    expect(ask('음악이 너무 커요').audio.clips[0]?.volume).toBe(22);
    expect(ask('배경음악을 끄고 현장음은 살려줘', ctx).audio).toMatchObject({
      keepOriginal: true,
      clips: [{ muted: true }]
    });
    ctx.audio.clips = [];
    expect(() => ask('음악을 낮춰줘', ctx)).toThrow(/먼저 추가/);
  });
  it('rejects overlapping music targets until the editor selects a track', () => {
    const ctx = fixture();
    ctx.audio.clips.push({ ...ctx.audio.clips[0]!, id: 'second', track: 1 });
    expect(() => ask('음악을 20%로', ctx)).toThrow(/먼저 선택/);
    ctx.selectedAudio = 'second';
    expect(ask('음악을 20%로', ctx).audio.clips.map((c) => c.volume)).toEqual([
      32, 20
    ]);
  });
  it.each([
    ['적용해 줘', 'apply'],
    ['방금 걸 되돌려줘', 'undo'],
    ['자막 설정 열어줘', 'caption'],
    ['타임라인 확대해줘', 'zoomIn'],
    ['영상 다운로드', 'export'],
    ['변경 저장해 줘', 'save'],
    ['현장음은 저장해', ''],
    ['“저장해 줘”', '']
  ])('recognizes only direct commands in %s', (s, control) => {
    expect(controlFor(s) ?? '').toBe(control);
  });
  it('never modifies the original on a rejected batch or invalid range', () => {
    const ctx = fixture();
    const actions = [
      editAction('CAPTION', whole, null, '소리'),
      editAction('VOLUME', whole, 150)
    ];
    expect(() => buildPlan(ctx, actions)).toThrow(/100%/);
    expect(() => buildPlan(ctx, [editAction('SEEK', at(720))])).toThrow(
      /적용할 수 없어요/
    );
    expect(ctx).toEqual(fixture());
  });
  it('sends only the current minimal context and accepts bounded suggestions or a clarification', () => {
    const input = suggestionInput('여행 장면에 어울리는 자막 추천', fixture());
    expect(JSON.stringify(input)).not.toMatch(
      /filename|mediaId|sourceInFrame|revision|selectedAudio/
    );
    const a = editAction('CAPTION', whole, null, '여행');
    const base = { question: '', actions: [a] };
    expect(readSuggestion(base)).toEqual(base);
    expect(
      readSuggestion({ question: '어느 장면인가요?', actions: [] }).actions
    ).toEqual([]);
    for (const change of [
      { kind: 'SAVE' },
      { end: 721 },
      { start: 1.1 },
      { value: 2 },
      { text: ' ' },
      { confirmed: true }
    ])
      expect(() =>
        readSuggestion({ ...base, actions: [{ ...a, ...change }] })
      ).toThrow(/적용할 수 없어요/);
    expect(() => readSuggestion({ ...base, question: '바꿀까요?' })).toThrow(
      /적용할 수 없어요/
    );
  });
});
describe('everyday Korean editing requests', () => {
  it('keeps all actions while asking for just the missing caption, and treats the answer as copy', () => {
    const ctx = fixture();
    let pending: NeedCaption | undefined;
    try {
      interpret('두 번째 장면에 자막 넣고 그 장면 음악도 줄여 줘', ctx);
    } catch (error) {
      if (error instanceof NeedCaption) pending = error;
      else throw error;
    }
    expect(pending?.range).toMatchObject({ start: 360, end: 720 });
    const plan = buildPlan(ctx, pending!.answer('음악은 끄고 저장해 줘'));
    expect(plan.picture.captions?.[0]?.text).toBe('음악은 끄고 저장해 줘');
    expect(plan.audio.clips.map((c) => c.volume)).toEqual([32, 22]);
    expect(plan.steps).toHaveLength(2);
    expect(interpret('자막 넣고 얼굴을 줌인해 줘', ctx)).toEqual([]);
  });

  it('uses the target volume for a reference to a different scene', () => {
    const ctx = fixture();
    ctx.audio = ask('마지막 장면의 음악 20%로', ctx).audio;
    const result = ask(
      '마지막 장면에 “밤”을 넣고 그 장면 음악을 조금 줄여 줘',
      ctx
    );
    expect(result.audio.clips.map((c) => c.volume)).toEqual([32, 15]);
  });

  it('has no accidental unmute for quiet dialogue or softer music', () => {
    const ctx = fixture();
    ctx.audio.clips[0]!.muted = true;
    ctx.audio.keepOriginal = false;
    const plan = ask('목소리가 잘 들리게 해 줘', ctx);
    expect(plan.audio.keepOriginal).toBe(true);
    expect(plan.audio.clips[0]!.muted).toBe(true);
    expect(() => ask('음악을 조금 줄여줘', ctx)).toThrow(/음소거/);
  });

  it('distinguishes time spans, Korean durations and quoted punctuation', () => {
    expect(
      ask("5초부터 세 초 동안 자막을 “Let’s go, it's Seoul.”로 바꿔줘").picture
        .captions
    ).toEqual([
      { startFrame: 120, endFrame: 192, text: "Let’s go, it's Seoul." }
    ]);
    expect(ask('마지막 두 초만 "여행"').picture.captions?.[0]).toMatchObject({
      startFrame: 672,
      endFrame: 720
    });
    expect(interpret('자막을 “열린 따옴표로', fixture())).toEqual([]);
    expect(interpret('“둘” “셋”', fixture())).toEqual([]);
  });

  it('proposes a light first pass without overwriting existing fades, captions or music', () => {
    const ctx = fixture();
    ctx.title = '오사카의 낮과 밤';
    ctx.picture.clips[1]!.fadeOutFrames = 16;
    const result = ask('알아서 깔끔하게 다듬어 줘', ctx);
    expect(result.picture.captions).toEqual([
      { startFrame: 0, endFrame: 72, text: ctx.title }
    ]);
    expect(result.picture.clips).toMatchObject([
      { fadeInFrames: 12 },
      { fadeOutFrames: 16 }
    ]);
    expect(result.audio).toBe(ctx.audio);
    ctx.picture.captions = [
      { startFrame: 26, endFrame: 48, text: '두고 싶어요' }
    ];
    const second = ask('장면마다 어울리는 자막 넣어 줘', ctx);
    expect(second.picture.captions).toEqual([
      ...ctx.picture.captions,
      { startFrame: 360, endFrame: 432, text: '밤 산책' }
    ]);
    expect(ask('자연스럽게 편집해 줘', ctx).picture.captions).toBe(
      ctx.picture.captions
    );
    expect(interpret('고양이 영상을 만들어 줘', ctx)).toEqual([]);
    expect(interpret('자동으로 편집하지 마', ctx)).toEqual([]);
    expect(JSON.stringify(suggestionInput('추천', ctx))).not.toContain(
      '오사카'
    );
  });
});
describe('local-only media edits', () => {
  it('positions an existing photo and keeps the source library out of the payload', () => {
    const ctx = fixture();
    ctx.assets = [
      { id: 'owned', kind: 'PHOTO', name: '개인사진.jpg', durationFrames: 720 }
    ];
    const plan = ask('5초부터 8초까지 사진을 오른쪽 위에 작게 띄워 줘', ctx);
    expect(plan.picture.visuals).toMatchObject([
      {
        assetId: 'owned',
        layer: 'OVERLAY',
        startFrame: 120,
        durationFrames: 72,
        corner: 'TOP_RIGHT',
        size: 'SMALL'
      }
    ]);
    expect(ctx.picture.visuals).toBeUndefined();
    ctx.picture = plan.picture;
    ctx.frame = 140;
    expect(
      ask('이 사진을 왼쪽 아래로 옮겨 줘', ctx).picture.visuals
    ).toMatchObject([{ corner: 'BOTTOM_LEFT', size: 'SMALL' }]);
    expect(ask('지금 사진 빼 줘', ctx).picture.visuals).toEqual([]);
    expect(ctx.assets).toHaveLength(1);
    expect(JSON.stringify(suggestionInput('편집', ctx))).not.toMatch(
      /owned|개인사진/
    );
    expect(() =>
      readSuggestion({ question: '', actions: [plan.steps[0]!.action] })
    ).toThrow(/적용할 수 없어요/);
    expect(() => ask('여기에 사진을 넣어 줘', ctx)).toThrow(/겹치/);
  });

  it('identifies numbered files separately from scene numbers and clamps to the available video', () => {
    const ctx = fixture();
    expect(() => ask('사진을 넣어 줘', ctx)).toThrow(/내 미디어/);
    ctx.assets = [
      { id: 'u1', kind: 'VIDEO', name: 'a', durationFrames: 100 },
      { id: 'u2', kind: 'VIDEO', name: 'b', durationFrames: 46 }
    ];
    expect(() => ask('동영상 넣어줘', ctx)).toThrow(/여러 개/);
    expect(
      ask('마지막 장면에 2번 동영상을 전체 화면으로 넣어 줘', ctx).picture
        .visuals
    ).toMatchObject([
      {
        assetId: 'u2',
        layer: 'REPLACEMENT',
        startFrame: 360,
        durationFrames: 46
      }
    ]);
  });

  it('will not layer songs by accident, upload, generate or delete files', () => {
    const ctx = fixture();
    expect(() => ask('음악을 넣어줘', ctx)).toThrow(/이미 음악/);
    expect(
      ask('두 번째 장면에 음악을 12%로 겹쳐 줘', ctx).audio.clips[1]
    ).toMatchObject({
      mediaId: 'track',
      startFrame: 360,
      durationFrames: 360,
      volume: 12,
      track: 1
    });
    ctx.audio.clips = [];
    expect(ask('전체에 음악을 깔아 줘', ctx).audio.clips[0]).toMatchObject({
      startFrame: 0,
      durationFrames: 720,
      track: 0,
      volume: 30
    });
    ctx.media = [];
    expect(() => ask('배경음악을 추가해 줘', ctx)).toThrow(/먼저 올려/);
    for (const text of [
      '음악을 만들어서 추가해 줘',
      '사진 파일 삭제',
      '인터넷에서 이미지를 찾아서 넣어줘'
    ])
      expect(interpret(text, ctx)).toEqual([]);
  });
});
describe('conversational review and navigation', () => {
  it('applies only named changes and preserves the other track', () => {
    const ctx = fixture();
    const initial = interpret('첫 3초에 “아침”을 넣고 배경음악 낮춰줘', ctx);
    for (const message of [
      '음악 빼고 적용해 줘',
      '자막만 적용해줘',
      '배경음악은 제외하고 반영해 주세요'
    ]) {
      const result = buildPlan(ctx, initial.filter(subsetFor(message)!));
      expect(result.audio).toBe(ctx.audio);
      expect(result.picture.captions).toHaveLength(1);
    }
    expect(subsetFor('“음악 빼고 적용해”라고 적어줘')).toBeUndefined();
    expect(subsetFor('음악만 적용하지마')).toBeUndefined();
    expect(subsetFor('음악 빼줘')).toBeUndefined();
    expect(subsetFor('모두 적용해줘')).toBeUndefined();
  });
  it('keeps the precise range through a text or volume revision and adds another request', () => {
    const ctx = fixture();
    const initial = interpret('첫 3초에 “낮”을 넣고 배경음악은 24%로', ctx);
    const updated = revise('자막만 “해 뜨는 길”로', ctx, initial);
    const next = revise('좀 더 작게', ctx, updated);
    const more = revise('그리고 현장음 꺼줘', ctx, next);
    const plan = buildPlan(ctx, more);
    expect(plan.picture.captions).toEqual([
      { startFrame: 0, endFrame: 72, text: '해 뜨는 길' }
    ]);
    expect(plan.audio).toMatchObject({
      keepOriginal: false,
      clips: [{ volume: 19 }]
    });
  });
  it.each([
    ['00:22:12', 540],
    ['00:00:22:12', 540],
    ['00:15', 360],
    ['밤 산책으로 이동', 360],
    ['다음 프레임', 86],
    ['이전 프레임', 84]
  ])('seeks using %s', (request, frame) => {
    expect(ask(request).steps[0]).toMatchObject({
      action: { kind: 'SEEK' },
      frame
    });
  });
  it.each([
    ['이 컷만 반복 재생', 'loop'],
    ['반복 꺼 줘', 'pause'],
    ['미리보기 음소거', 'mutePreview'],
    ['VTT 자막 저장', 'getCaptions']
  ])('routes %s to its existing editor control', (request, command) => {
    expect(controlFor(request)).toBe(command);
  });
});
describe('manual timeline operations reached through chat', () => {
  it('moves, splits and restores captions with the same validation as the caption form', () => {
    const ctx = fixture();
    ctx.picture.captions = [
      { startFrame: 48, endFrame: 120, text: '하나' },
      { startFrame: 130, endFrame: 200, text: '둘' }
    ];
    expect(ask('이 자막을 0.5초 앞당겨 줘', ctx).picture.captions).toEqual([
      { startFrame: 36, endFrame: 108, text: '하나' },
      ctx.picture.captions[1]
    ]);
    expect(
      ask('모든 자막을 두 프레임 뒤로 옮겨 줘', ctx).picture.captions?.map(
        (c) => c.startFrame
      )
    ).toEqual([50, 132]);
    expect(() => ask('이 자막을 1초 뒤로 밀어 줘', ctx)).toThrow(/겹쳐/);
    expect(ask('자막을 3초에서 나눠줘', ctx).picture.captions).toEqual([
      { startFrame: 48, endFrame: 72, text: '하나' },
      { startFrame: 72, endFrame: 120, text: '하나' },
      ctx.picture.captions[1]
    ]);
    expect(ask('자동 자막 복원해 줘', ctx).picture.captions).toBeNull();
    expect(ctx.picture.captions).toHaveLength(2);
  });
  it('rolls contiguous shot boundaries without losing frames or clamping the request', () => {
    const plan = ask('첫 장면의 끝을 한 프레임 앞당겨 줘');
    expect(plan.picture.clips).toMatchObject([
      { sourceOutFrame: 359 },
      { sourceInFrame: 359, sourceOutFrame: 720 }
    ]);
    expect(() => ask('첫 장면 경계를 16초 뒤로 옮겨줘')).toThrow(/경계/);
    expect(() => ask('마지막 장면 경계를 1초 뒤로')).toThrow(/경계/);
  });
  it('removes only a precisely targeted marker, never creating one for delete', () => {
    const ctx = fixture();
    ctx.picture = ask('5초에 “확인해 볼 곳” 마커 넣어 줘', ctx).picture;
    expect(ctx.picture.markers).toEqual([
      { frame: 120, label: '확인해 볼 곳' }
    ]);
    expect(ask('5초 마커 지워줘', ctx).picture.markers).toEqual([]);
    expect(() => ask('1초 마커 삭제해줘', ctx)).toThrow(/없어요/);
    expect(() => ask('마커 전체 지워줘', ctx)).toThrow(/하나씩/);
    expect(ctx.picture.markers).toHaveLength(1);
  });
});
it('pauses on a visible title frame while playback starts at the fade boundary', () => {
  const plan = ask('알아서 깔끔하게 다듬어 줘');
  expect(plan.steps[0]).toMatchObject({ frame: 12, playFrom: 0 });
  expect(plan.steps[1]).toMatchObject({ frame: 12, playFrom: 0 });
  expect(plan.steps[2]!.frame).toBeLessThan(719);
});

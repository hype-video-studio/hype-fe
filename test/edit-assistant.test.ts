import { describe, it, expect } from 'vitest';
import {
  editFallback,
  revise,
  subsetFor
} from '~/utils/editor/assistant/dialog';
import {
  toolRequest,
  translatedCaptions,
  voicePlacement
} from '~/utils/editor/assistant/tools';
import { parsePictureDraft } from '~/utils/editor/pictureDraft';
import {
  captionsFile,
  picturePositions,
  pictureAt,
  timelineCaptions
} from '#shared/studio-timeline';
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
  it('keeps narration and music independent when both occupy the same interval', () => {
    const ctx = fixture();
    expect(() => ask('내레이션 음량 40%', ctx)).toThrow(/내레이션이 없어요/);
    ctx.media.push({
      id: 'voice',
      name: '내레이션 · 여성 2.wav',
      durationFrames: 720
    });
    ctx.audio.clips.push({
      ...ctx.audio.clips[0]!,
      id: 'second',
      mediaId: 'voice',
      track: 1,
      volume: 88,
      sourceInFrame: 0
    });
    expect(
      ask('내레이션 음량 40%', ctx).audio.clips.map((c) => c.volume)
    ).toEqual([32, 40]);
    expect(
      ask('배경음악을 15%로', ctx).audio.clips.map((c) => c.volume)
    ).toEqual([15, 88]);
    expect(ask('내레이션 꺼 줘', ctx).audio.clips.map((c) => c.muted)).toEqual([
      false,
      true
    ]);
    expect(ask('내레이션을 좀 더 작게 해 줘', ctx).steps[0]?.title).toBe(
      '내레이션 크기'
    );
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
    ['유튜브 쇼츠 업로드', 'youtube'],
    ['YouTube Shorts에 올려 줘', 'youtube'],
    ['이 영상을 유튜브 쇼츠로 업로드해 주세요', 'youtube'],
    ['“유튜브 쇼츠 업로드”를 자막으로 넣어 줘', ''],
    ['유튜브 쇼츠 업로드 취소', ''],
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

  function tenScenes() {
    const ctx = fixture();
    ctx.title = '오사카의 낮과 밤';
    ctx.sources = Array.from({ length: 10 }, (_, i) => ({
      startFrame: i * 72,
      endFrame: (i + 1) * 72,
      title: '장소 ' + (i + 1),
      caption: ''
    }));
    ctx.picture.clips = ctx.sources.map(
      ({ startFrame, endFrame }, cutIndex) => ({
        id: String(cutIndex),
        cutIndex,
        sourceInFrame: startFrame,
        sourceOutFrame: endFrame
      })
    );
    return ctx;
  }

  it('reuses the chosen title and captions ten local scenes without widening remote permissions', () => {
    const ctx = tenScenes();
    expect(
      ask('첫 3초에 아까 고른 제목을 자막으로 넣어 줘', ctx).picture.captions
    ).toEqual([{ startFrame: 0, endFrame: 72, text: ctx.title }]);
    const plan = ask('장면마다 제목을 자막으로 넣어 줘', ctx);
    expect(plan.picture.captions).toEqual(
      ctx.sources.map(({ startFrame, endFrame, title }) => ({
        startFrame,
        endFrame,
        text: title
      }))
    );
    expect(() =>
      readSuggestion({ question: '', actions: plan.steps.map((s) => s.action) })
    ).toThrow(/적용할 수 없어요/);
  });

  it('keeps a joined request on the specified cut unless another scope is given', () => {
    const ctx = tenScenes();
    const plan = ask('7번 컷에 “야경” 자막 넣고 음악은 15%로', ctx);
    expect(
      plan.audio.clips.map((c) => [c.startFrame, c.durationFrames, c.volume])
    ).toEqual([
      [0, 432, 32],
      [432, 72, 15],
      [504, 216, 32]
    ]);
    expect(
      ask('7번 컷에 “야경”을 넣고 8번 컷 음악은 15%로', ctx).steps[1]?.action
    ).toMatchObject({ start: 504, end: 576 });
    expect(
      ask('7번 컷에 “야경”을 넣고 영상 전체 음악은 15%로', ctx).steps[1]?.action
    ).toMatchObject(whole);
    expect(
      ask('7번 컷 음악은 15%로 하고 자막은 빼 줘', {
        ...ctx,
        picture: plan.picture
      }).picture.captions
    ).toEqual([]);
    expect(ask('7번 컷에 “5초 뒤 음악 35%”라고 써 줘', ctx).steps).toHaveLength(
      1
    );
  });

  it.each([
    ['7번 컷 첫 2초에 “야경” 넣어 줘', 432, 480],
    ['7번 컷 마지막 1초에 “야경” 넣어 줘', 480, 504],
    ['7번 컷에 2초 동안 “야경” 넣어 줘', 432, 480],
    ['3번부터 5번 컷까지 음악 20%로 줄여 줘', 144, 360],
    ['3번 컷부터 5번 컷까지 음악 20%로 줄여 줘', 144, 360],
    ['3~5번 컷 음악 20%로 줄여 줘', 144, 360]
  ])('uses the requested subrange in %s', (message, start, end) => {
    expect(ask(message, tenScenes()).steps[0]?.action).toMatchObject({
      start,
      end
    });
  });

  it('does not spill past the selected shot or silently skip a requested cut', () => {
    const ctx = tenScenes();
    for (const message of [
      '7번 컷 첫 5초에 “야경”',
      '5번 컷부터 3번 컷까지 음악 20%로',
      '3번 컷부터 15번 컷까지 음악 20%로',
      '-1초에 마커 넣어 줘',
      '-2번 컷 음악을 줄여 줘',
      '3번 컷과 8번 컷 음악을 낮춰 줘'
    ]) {
      expect(() => ask(message, ctx)).toThrow(/장면|음수/);
    }
  });

  it('resolves scene titles before treating quoted text as caption copy', () => {
    expect(ask('“밤 산책” 장면 보여 줘').steps[0]?.action).toMatchObject({
      kind: 'SEEK',
      start: 360
    });
    expect(ask('“밤 산책” 컷 음악 15%로').steps[0]?.action).toMatchObject({
      kind: 'VOLUME',
      start: 360,
      end: 720,
      value: 15
    });
    expect(
      ask('밤 산책 장면에 “출발” 자막 달아줘').picture.captions?.[0]
    ).toMatchObject({ startFrame: 360, text: '출발' });
    expect(() => ask('“없는 제목” 장면 보여 줘')).toThrow(/제목/);
    expect(
      ask('첫 장면에 “밤 산책” 자막을 달아줘').steps[0]?.action
    ).toMatchObject({ kind: 'CAPTION', text: '밤 산책', start: 0 });
    const ctx = fixture();
    ctx.picture = ask('18초에서 나눠 줘', ctx).picture;
    expect(() => ask('“밤 산책” 컷 음악을 낮춰 줘', ctx)).toThrow(/같은 제목/);
  });

  it('places a moved clip on the requested side even when its removal changes the target index', () => {
    const order = (msg: string) =>
      ask(msg, tenScenes()).picture.clips.map((c) => c.cutIndex + 1);
    expect(order('3번 컷을 5번 컷 뒤로 옮겨 줘')).toEqual([
      1, 2, 4, 5, 3, 6, 7, 8, 9, 10
    ]);
    expect(order('7번 컷을 3번 컷 앞으로 옮겨 줘')).toEqual([
      1, 2, 7, 3, 4, 5, 6, 8, 9, 10
    ]);
    expect(order('7번 컷을 3번 컷 뒤로 옮겨 줘')).toEqual([
      1, 2, 3, 7, 4, 5, 6, 8, 9, 10
    ]);
  });

  it('applies all requested joins and keeps remote proposals capped at eight', () => {
    const ctx = tenScenes();
    const result = ask('모든 컷 전환을 부드럽게 해 줘', ctx);
    expect(result.steps).toHaveLength(18);
    result.picture.clips.forEach((c, i) => {
      expect(c.fadeOutFrames ?? 0).toBe(i === 9 ? 0 : 12);
      expect(c.fadeInFrames ?? 0).toBe(i === 0 ? 0 : 12);
    });
    expect(
      ask('7번 컷과 8번 컷 사이에 전환 넣어 줘', ctx).steps.map(
        (s) => s.action.start
      )
    ).toEqual([432, 504]);
    expect(() => ask('7번 컷과 9번 컷 사이에 전환 넣어 줘', ctx)).toThrow(
      /맞닿은/
    );
    expect(
      ask('모든 장면에 자막 넣고 음악도 20%로 조절해 줘', ctx).steps
    ).toHaveLength(11);
    expect(() =>
      readSuggestion({
        question: '',
        actions: result.steps.map((s) => s.action)
      })
    ).toThrow(/적용할 수 없어요/);
  });

  it('distinguishes a cue timestamp from the distance it should move', () => {
    const ctx = fixture();
    ctx.picture.captions = [
      { startFrame: 120, endFrame: 144, text: 'A' },
      { startFrame: 180, endFrame: 202, text: 'B' }
    ];
    ctx.frame = 190;
    expect(ask('5초 자막을 1초 앞당겨 줘', ctx).picture.captions).toEqual([
      { startFrame: 96, endFrame: 120, text: 'A' },
      ctx.picture.captions[1]
    ]);
    expect(
      ask('5초 자막을 한 프레임 뒤로 옮겨 줘', ctx).picture.captions?.[0]
        ?.startFrame
    ).toBe(121);
  });

  it('never writes a color as text or splits at an absolute time for a trim', () => {
    expect(ask('자막을 노란색으로 해 줘').picture.captions?.[0]).toMatchObject({
      text: '첫 여행',
      style: { color: '#FFDE36' }
    });
    expect(interpret('7번 컷을 3초로 잘라 줘', tenScenes())[0]?.kind).toBe(
      'RETIME'
    );
    expect(ask('자막을 “노란색”으로 바꿔 줘').picture.captions?.[0]?.text).toBe(
      '노란색'
    );
    expect(controlFor('어떤 편집 할 수 있어?')).toBe('help');
  });

  it('keeps unsupported edits from turning into literal captions or removing a cue', () => {
    for (const message of [
      '모든 자막을 영어로 바꿔 줘',
      '자막을 영어로 번역해 줘',
      '장면마다 영어 자막 넣어 줘',
      '자막을 불가능한 색으로 바꿔 줘',
      '7번 컷만 자막 꺼 줘',
      '7번 컷에서만 자막 켜 줘',
      '7번 컷에 “안녕” 넣고 나머지 음악은 10%로 줄여 줘'
    ])
      expect(interpret(message, tenScenes())).toEqual([]);
    expect(
      ask('첫 장면에 “영어로 번역해 줘” 자막을 넣어 줘').picture.captions?.[0]
        ?.text
    ).toBe('영어로 번역해 줘');
    expect(() => ask('없는 제목 장면에서 음악 꺼 줘')).toThrow(/제목/);
    expect(ask('자막 꺼 줘').steps[0]?.action.kind).toBe('CAPTIONS');
  });

  it('only deletes the quoted cue where the text and time both match', () => {
    const ctx = fixture();
    ctx.picture.captions = [
      { startFrame: 100, endFrame: 180, text: '윗길' },
      { startFrame: 380, endFrame: 440, text: '아랫길' }
    ];
    expect(
      ask('2번 컷에 있는 “아랫길” 자막 지워 줘', ctx).picture.captions
    ).toEqual([ctx.picture.captions[0]]);
    expect(() => ask('2번 컷에 있는 “윗길” 자막 지워 줘', ctx)).toThrow(/문구/);
  });

  it('keeps both requests across a natural sentence break or short follow-up', () => {
    const ctx = tenScenes();
    const a = interpret('7번 컷에 “야경” 자막 넣어줘 음악은 15%로', ctx);
    expect(a.map((v) => [v.kind, v.start, v.end])).toEqual([
      ['CAPTION', 432, 504],
      ['VOLUME', 432, 504]
    ]);
    expect(revise('음악도 15%로', ctx, a.slice(0, 1))).toEqual(a);
    expect(
      revise('그리고 영상 전체 음악 20%로', ctx, a.slice(0, 1))[1]
    ).toMatchObject({ ...whole, kind: 'VOLUME', value: 20 });
    expect(
      ask('7번 컷 음악은 21%로, 8번 컷은 30%로', ctx).audio.clips.map(
        (c) => c.volume
      )
    ).toEqual([32, 21, 30, 32]);
  });

  it('resolves the ends of a span and restricts transitions to its internal joins', () => {
    const ctx = tenScenes();
    expect(
      ask('7번 컷부터 마지막 컷까지 음악은 10%로', ctx).steps[0]?.action
    ).toMatchObject({ start: 432, end: 720 });
    expect(
      ask('처음부터 3번 컷까지 음악은 10%로', ctx).steps[0]?.action
    ).toMatchObject({ start: 0, end: 216 });
    expect(
      ask('3번 컷부터 5번 컷까지 전환을 부드럽게 해 줘', ctx).steps.map(
        (s) => s.action.start
      )
    ).toEqual([144, 216, 216, 288]);
    expect(
      ask('3번 컷을 1번 컷 자리로 옮겨 줘', ctx).picture.clips[0]?.cutIndex
    ).toBe(2);
  });

  it('exchanges named shots without shifting intermediate shots or the two other tracks', () => {
    const ctx = tenScenes();
    ctx.picture.captions = [{ startFrame: 60, endFrame: 100, text: '유지' }];
    const swapped = ask('2번과 4번 순서 바꿔 줘', ctx);
    expect(swapped.picture.clips.map((c) => c.cutIndex)).toEqual([
      0, 3, 2, 1, 4, 5, 6, 7, 8, 9
    ]);
    expect(swapped.picture.captions).toEqual(ctx.picture.captions);
    expect(swapped.audio).toBe(ctx.audio);
    expect(
      ask('7번 컷이랑 8번 컷 순서 바꿔 줘', ctx).picture.clips[6]?.cutIndex
    ).toBe(7);
    expect(
      ask('첫 장면과 마지막 장면을 바꿔 줘', ctx).picture.clips[0]?.cutIndex
    ).toBe(9);
    expect(() => ask('2번 컷과 12번 컷 순서 바꿔 줘', ctx)).toThrow(/장면/);
    expect(() => ask('2번과 4번 순서 바꿔 줘, 음악은 12%로', ctx)).toThrow(
      /하나씩/
    );
    expect(() =>
      readSuggestion({ actions: [swapped.steps[0]!.action], question: '' })
    ).toThrow(/적용할 수 없어요/);
    expect(ctx.picture.clips).toEqual(tenScenes().picture.clips);
  });
  it('only changes the requested track when the other is explicitly protected', () => {
    const ctx = tenScenes();
    for (const text of [
      '7번 컷에서 자막은 건드리지 말고 음악만 줄여 줘',
      '7번 컷 자막은 그대로 두고 음악만 10%로 줄여 줘'
    ]) {
      const result = ask(text, ctx);
      expect(result.picture).toBe(ctx.picture);
      expect(result.steps.map((s) => s.action)).toMatchObject([
        { kind: 'VOLUME', start: 432, end: 504 }
      ]);
    }
    const changed = ask(
      '7번 컷의 음악은 건드리지 말고 “야경” 자막만 달아 줘',
      ctx
    );
    expect(changed.picture.captions).toEqual([
      { startFrame: 432, endFrame: 504, text: '야경' }
    ]);
    expect(changed.audio).toBe(ctx.audio);
    expect(
      interpret('7번 컷의 음악은 건드리지 말고 음악을 꺼 줘', ctx)
    ).toEqual([]);
    expect(
      interpret('7번 컷 자막은 건드리지 말고 영상도 바꿔 줘', ctx)
    ).toEqual([]);
  });

  it.each([
    ['배속 바꿔 줘', '배속'],
    ['나레이션 자동으로 만들어 줘', '내레이션'],
    ['자막을 음성에 맞춰 줘', '자막 설정']
  ])(
    'explains limits when the local editor cannot handle %s',
    (message, reason) => {
      expect(interpret(message, tenScenes())).toEqual([]);
      expect(editFallback(message)).toContain(reason);
    }
  );

  it.each([
    ['3번 컷만 삭제해 줘', 648, 9],
    ['7번 컷을 2초로 잘라 줘', 696, 10],
    ['첫 1초를 잘라 내 줘', 696, 10],
    ['첫 장면만 1초 줄여 줘', 696, 10],
    ['영상 3초부터 5초까지 잘라 줘', 672, 10],
    ['6번 장면을 2배속으로 해 줘', 684, 10],
    ['2번부터 4번 컷까지 삭제해 줘', 504, 7],
    ['마지막 장면 0.5배속으로', 792, 10],
    ['전체 영상 0.25배속으로', 2880, 10]
  ] as const)(
    'rebuilds the clock and the restorable draft for %s',
    (message, duration, clips) => {
      const ctx = tenScenes();
      const plan = ask(message, ctx);
      expect(plan.picture.durationFrames).toBe(duration);
      expect(plan.picture.clips).toHaveLength(clips);
      expect(plan.audio.clips[0]?.durationFrames).toBe(Math.min(980, duration));
      expect(
        parsePictureDraft(JSON.stringify(plan.picture), 10)
      ).not.toBeNull();
      expect(ctx.picture.clips).toHaveLength(10);
      expect(ctx.audio.clips[0]?.durationFrames).toBe(720);
    }
  );
  it('keeps a common frame clock for audio, manual cues, markers and media', () => {
    const ctx = tenScenes();
    ctx.picture.markers = [
      { label: '지움', frame: 145 },
      { label: '유지', frame: 600 }
    ];
    ctx.picture.captions = [
      {
        startFrame: 100,
        endFrame: 250,
        text: '범위',
        style: { color: '#FFFFFF' }
      },
      { startFrame: 430, endFrame: 600, text: '마지막' }
    ];
    ctx.picture.visuals = [
      {
        id: 'x',
        assetId: 'foo',
        startFrame: 300,
        sourceInFrame: 0,
        durationFrames: 50,
        layer: 'OVERLAY'
      }
    ];
    const result = ask('3번 컷 삭제해 줘', ctx);
    expect(result.picture.markers).toEqual([{ label: '유지', frame: 528 }]);
    expect(result.picture.captions).toEqual([
      {
        startFrame: 100,
        endFrame: 178,
        text: '범위',
        style: { color: '#FFFFFF' }
      },
      { startFrame: 358, endFrame: 528, text: '마지막' }
    ]);
    expect(result.picture.visuals?.[0]?.startFrame).toBe(228);
    expect(
      ask('마지막 컷 자막을 “끝”으로', {
        ...ctx,
        ...result
      }).picture.captions?.at(-1)?.endFrame
    ).toBe(648);
    expect(() => ask('28초에 마커 남겨 줘', { ...ctx, ...result })).toThrow(
      /이 변경은 적용할 수 없어요/
    );
  });
  it('maps source frames, restores normal speed and preserves styling when editing text', () => {
    const ctx = fixture();
    ctx.sources[0]!.caption = '처음';
    ctx.sources[1]!.caption = '마지막';
    const slow = ask('첫 장면을 0.5배속으로', ctx);
    expect(
      pictureAt(picturePositions(slow.picture.clips), 300)?.sourceFrame
    ).toBe(150);
    const cues = timelineCaptions(slow.picture.clips, ctx.sources);
    expect(cues[1]?.startFrame).toBe(720);
    expect(
      captionsFile([{ startFrame: 1440, endFrame: 2880, text: '가' }])
    ).toContain('00:01:00.000 --> 00:02:00.000');
    const normal = ask('첫 장면 1배속으로', { ...ctx, ...slow });
    expect(normal.picture.durationFrames).toBe(720);
    const styled = ask('2번 컷 자막을 위로 빨간색 36px 굵게 해 줘', ctx);
    expect(styled.picture.captions?.[0]?.style).toBeUndefined();
    const next = ask('2번 컷 자막을 “안녕”으로 바꿔 줘', { ...ctx, ...styled });
    expect(next.picture.captions?.[1]).toMatchObject({
      text: '안녕',
      style: { color: '#FF4949', font: 'BOLD', size: 36, position: 'TOP' }
    });
  });
  it('refuses destructive or ambiguous edits before touching the draft', () => {
    for (const [msg, reason] of [
      ['전체 영상 5배속', /배속/],
      ['전체 영상 0배속', /배속/],
      ['0초부터 30초까지 삭제', /전부 지울 수 없어요/],
      ['첫 장면을 0초로 잘라 줘', /한 프레임/],
      ['자막 크기 120px로 바꿔 줘', /16~72px/],
      ['1번 컷 모자이크하고 2번 컷 삭제해 줘', /하나씩/]
    ] as const)
      expect(() => ask(msg, tenScenes())).toThrow(reason);
    expect(interpret('첫 장면 삭제하지 마', tenScenes())).toEqual([]);
    expect(
      ask('3번 컷에 “얼굴 모자이크” 자막 넣어 줘', tenScenes()).steps.map(
        (s) => s.action.kind
      )
    ).toEqual(['CAPTION']);
    expect(
      ask('영상 3초부터 5초까지 잘라 줘').picture.clips.map((c) => [
        c.sourceInFrame,
        c.sourceOutFrame
      ])
    ).toEqual([
      [0, 72],
      [120, 360],
      [360, 720]
    ]);
  });
  it('combines specific visual treatments without affecting unrelated cuts', () => {
    const ctx = tenScenes();
    const next = ask('3번 컷 흔들림 보정해 줘', ctx);
    const mosaic = ask('3번 컷 인물 얼굴을 모자이크 처리해 줘', {
      ...ctx,
      ...next
    });
    const graded = ask('3번 컷 색보정해 줘', { ...ctx, ...mosaic });
    expect(graded.picture.clips[2]?.look).toMatchObject({
      contrast: 106,
      saturation: 110,
      mosaic: 'FACES',
      stabilize: true
    });
    expect(graded.picture.clips[1]?.look).toBeUndefined();
    const removed = ask('3번 컷 모자이크 해제해 줘', { ...ctx, ...graded });
    expect(removed.picture.clips[2]?.look?.mosaic).toBeUndefined();
    expect(removed.picture.clips[2]?.look?.stabilize).toBe(true);
    expect(ask('동영상을 가로로 바꿔 줘', ctx).picture.canvas).toBe(
      'LANDSCAPE'
    );
    expect(ask('정사각형으로 변경해 줘', ctx).picture.canvas).toBe('SQUARE');
  });
  it('does not invoke a worker on quoted content and validates translated strings', () => {
    const ctx = tenScenes();
    expect(toolRequest('“영어로 번역해 줘” 자막 넣어 줘', ctx)).toBeUndefined();
    expect(toolRequest('번역하지 마', ctx)).toBeUndefined();
    expect(toolRequest('나레이션 볼륨 30%', ctx)).toBeUndefined();
    for (const message of [
      '내레이션이 뭐야?',
      '내레이션 왜 없어?',
      '영어 자막은 어떻게 넣어?',
      '영어 자막 색상 바꿔 줘',
      '내레이션 크게 해 줘'
    ])
      expect(toolRequest(message, ctx)).toBeUndefined();
    expect(toolRequest('영어 자막을 한국어로 번역해 줘', ctx)).toMatchObject({
      source: 'en',
      target: 'ko'
    });
    expect(toolRequest('일본어로 한글 자막 바꿔 줘', ctx)).toMatchObject({
      source: 'ko',
      target: 'ja'
    });
    expect(() => toolRequest('한국어랑 영어 자막 만들어 줘', ctx)).toThrow(
      /방향/
    );
    const spec = toolRequest('장면마다 영어 자막 넣어 줘', ctx)!;
    expect(spec).toMatchObject({
      task: 'translate',
      target: 'en',
      fromTitles: true
    });
    expect(spec.lines).toHaveLength(10);
    expect(() => translatedCaptions(spec.lines, ['One'])).toThrow(
      /번역한 자막/
    );
    const translated = buildPlan(
      ctx,
      translatedCaptions(
        spec.lines,
        spec.lines.map((_, i) => 'Place ' + (i + 1))
      )
    );
    expect(translated.picture.captions?.[9]).toEqual({
      startFrame: 648,
      endFrame: 720,
      text: 'Place 10'
    });
    const voice = toolRequest('7번 컷만 차분한 남자 내레이션 만들어 줘', {
      ...ctx,
      ...translated
    })!;
    expect(voice).toMatchObject({
      task: 'narrate',
      voice: 'M2',
      lines: [{ start: 432, end: 504, text: 'Place 7' }]
    });
    expect(voicePlacement(ctx, voice.lines, 'temporary').clip).toMatchObject({
      startFrame: 432,
      durationFrames: 72,
      track: 1
    });
  });
  it('can keep the original audio only and understands explicit exceptions', () => {
    const ctx = tenScenes();
    expect(ask('오디오 다 빼 줘', ctx).audio.keepOriginal).toBe(false);
    const music = ask('배경음악 끄고 현장음만 남겨 줘', ctx);
    expect(music.audio.clips[0]?.muted).toBe(true);
    expect(music.audio.keepOriginal).toBe(true);
    expect(
      ask('7번 컷은 안 바꾸고 8번 컷 음악만 줄여 줘', ctx).steps[0]?.action
        .start
    ).toBe(504);
    expect(
      ask('첫 번째 장면에 “오사카” 세 번째 장면에 “다리” 자막 넣어 줘', ctx)
        .steps
    ).toHaveLength(2);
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

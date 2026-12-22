import { describe, expect, it } from 'vitest';
import { parsePictureDraft } from '~/utils/editor/pictureDraft';
import {
  captionFileName,
  captionsFile,
  followsSource,
  frameAtTime,
  mediaSeekTime,
  movePicture,
  movePictureRange,
  moveSelection,
  parseCaptionFile,
  pictureAt,
  picturePositions,
  restoreSceneCuts,
  rollPicture,
  samePictureEdit,
  sceneScript,
  snapPictureFrame,
  splitPicture,
  timelineCaptions,
  timelineScriptSegments
} from '../shared/studio-timeline';

const clips = [
  { id: 'one', cutIndex: 0, sourceInFrame: 0, sourceOutFrame: 96 },
  { id: 'two', cutIndex: 1, sourceInFrame: 96, sourceOutFrame: 216 },
  { id: 'three', cutIndex: 2, sourceInFrame: 216, sourceOutFrame: 360 },
  { id: 'four', cutIndex: 3, sourceInFrame: 360, sourceOutFrame: 720 }
];

describe('picture timeline', () => {
  it('maps timed shots to the right source and preserves edits saved on the two original videos', () => {
    const sourceCuts = clips.map(({ sourceInFrame, sourceOutFrame }, i) => ({
      startFrame: sourceInFrame,
      endFrame: sourceOutFrame,
      scriptIndex: sourceInFrame < 360 ? 0 : 1,
      title: '장면 ' + (i + 1),
      caption: '',
      scene: '연출 ' + (i + 1)
    }));
    const original = { revision: 0, clips, markers: [] };
    const view = { sourceCuts, original, arrangement: original };
    const script = {
      title: '두 편',
      musicStyle: null,
      cuts: ['오사카', '교토'].map((place, i) => ({
        title: place,
        place,
        scene: '전체',
        motion: '',
        photo: null,
        lyric: null,
        startSecond: i * 15,
        endSecond: (i + 1) * 15,
        continuePrevious: false
      }))
    };
    const scenes = sceneScript(script, sourceCuts);
    expect(scenes?.cuts[1]).toMatchObject({
      place: '오사카',
      title: '장면 2',
      endSecond: 9,
      scene: '연출 2'
    });
    expect(scenes?.cuts[3]).toMatchObject({
      place: '교토',
      startSecond: 15,
      endSecond: 30
    });
    expect(script.cuts).toHaveLength(2);
    const saved = {
      revision: 9,
      markers: [{ frame: 371, label: '여기' }],
      captions: [{ startFrame: 380, endFrame: 510, text: '그대로' }],
      clips: [
        { id: 'b', cutIndex: 1, sourceInFrame: 360, sourceOutFrame: 720 },
        {
          id: 'a',
          cutIndex: 0,
          sourceInFrame: 0,
          sourceOutFrame: 360,
          fadeInFrames: 8,
          fadeOutFrames: 9
        }
      ]
    };
    const restored = restoreSceneCuts(view, saved);
    expect(restored).toMatchObject({
      ...saved,
      clips: [
        clips[3],
        { ...clips[0], fadeInFrames: 8, fadeOutFrames: null },
        { ...clips[1], fadeInFrames: null, fadeOutFrames: null },
        { ...clips[2], fadeInFrames: null, fadeOutFrames: 9 }
      ]
    });
    expect(restoreSceneCuts(view, restored)).toBe(restored);
    const split = { ...saved, clips: splitPicture(saved.clips, 510, 'kept') };
    const manual = restoreSceneCuts(view, split);
    expect(manual.clips.map((c) => c.id)).toEqual(['four', 'a', 'kept']);
    expect(manual.clips[2]).toMatchObject({
      cutIndex: 1,
      sourceInFrame: 150,
      sourceOutFrame: 360
    });
    expect(picturePositions(manual.clips).at(-1)?.endFrame).toBe(720);
  });

  it('aligns script selections and timestamps after moving a split clip across a cut boundary', () => {
    const moved = [
      { id: 'b', cutIndex: 0, sourceInFrame: 81, sourceOutFrame: 160 },
      { id: 'a', cutIndex: 0, sourceInFrame: 0, sourceOutFrame: 81 }
    ];
    const cuts = [
      { startFrame: 0, endFrame: 96, title: '앞', caption: '하나' },
      { startFrame: 96, endFrame: 160, title: '뒤', caption: '둘' }
    ];
    const sections = timelineScriptSegments(moved, cuts);
    expect(sections).toEqual([
      { index: 0, sourceInFrame: 81, startFrame: 0, endFrame: 15 },
      { index: 1, sourceInFrame: 96, startFrame: 15, endFrame: 79 },
      { index: 0, sourceInFrame: 0, startFrame: 79, endFrame: 160 }
    ]);
    expect(timelineCaptions(moved, cuts)).toEqual(
      sections.map(({ index, startFrame, endFrame }) => ({
        startFrame,
        endFrame,
        text: cuts[index].caption
      }))
    );
  });
  it('recovers reordered and split clips without trusting broken browser data', () => {
    const reordered = [clips[2], clips[1], clips[0], clips[3]];
    const draft = {
      revision: 2,
      clips: splitPicture(reordered, 60, 'split'),
      markers: [{ frame: 85, label: '전경' }],
      captions: [{ startFrame: 12, endFrame: 83, text: '첨성대' }],
      captionsEnabled: false
    };
    const parse = (patch: Record<string, unknown>) =>
      parsePictureDraft(JSON.stringify({ ...draft, ...patch }), 4);
    expect(parse({})).toEqual(draft);
    expect(parsePictureDraft('{', 4)).toBeNull();
    expect(parse({ clips: [null] })).toBeNull();
    expect(parse({ clips: clips.slice(1) })).toBeNull();
    expect(parse({ clips: [...clips, clips[1]] })).toBeNull();
    expect(parse({ markers: [null] })).toBeNull();
    expect(
      parse({ captions: [{ startFrame: 0, endFrame: 721, text: '범위' }] })
    ).toBeNull();
    expect(parse({ visuals: [{}] })).toBeNull();
  });

  it('names standalone subtitles by project and sanitizes Windows file names', () => {
    expect(captionFileName('..\\경주 / 여행:?\n', '01234567-1111')).toBe(
      '경주 여행 - 자막 01234567.vtt'
    );
    expect(captionFileName('..::', null)).toBe('Hype - 자막.vtt');
    expect(captionFileName('🌌'.repeat(100), null)).toBe(
      '🌌'.repeat(40) + ' - 자막.vtt'
    );
  });

  it('keeps every 24fps frame through microsecond precision and repeated seeking', () => {
    let frame = 0;
    for (let i = 0; i <= 720; i++) {
      const exact = i / 24;
      expect(frameAtTime(Math.floor(exact * 1e6) / 1e6)).toBe(i);
      const target = mediaSeekTime(frame / 24);
      expect(Math.trunc(target * 1e6) / 1e6).toBeGreaterThanOrEqual(exact);
      expect(target - exact).toBeLessThan(0.000002);
      frame = frameAtTime(Math.trunc(target * 1e6) / 1e6) + 1;
    }
    expect(mediaSeekTime(30)).toBe(30);
  });

  it('moves a full generated range across editable cut boundaries without repeating or losing a frame', () => {
    let id = 0;
    const moved = movePictureRange(
      clips,
      [84, 224],
      clips.length,
      () => `split-${++id}`
    );
    const frames = moved.flatMap((clip) =>
      Array.from(
        { length: clip.sourceOutFrame - clip.sourceInFrame },
        (_, i) => clip.sourceInFrame + i
      )
    );
    expect(moved).toHaveLength(6);
    expect(frames.slice(-140)).toEqual(
      Array.from({ length: 140 }, (_, frame) => frame + 84)
    );
    expect([...frames].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 720 }, (_, frame) => frame)
    );
  });

  it('moves a storyboard group while preserving the order of its shots', () => {
    const original = [0, 1, 2, 3];
    expect(moveSelection(original, [2, 1], 4)).toEqual([0, 3, 1, 2]);
    expect(moveSelection(original, [1, 2], 1)).toBe(original);
  });
  it('places a suggested cut using half-open source ranges and preserves the full runtime when moved', () => {
    const moved = movePicture(clips, 'two', 0);
    expect(moved.map(({ id }) => id)).toEqual(['two', 'one', 'three', 'four']);
    const positions = picturePositions(moved);
    expect(pictureAt(positions, 119)?.sourceFrame).toBe(215);
    expect(pictureAt(positions, 120)?.sourceFrame).toBe(0);
    expect(positions.at(-1)?.endFrame).toBe(720);
    expect(followsSource(moved)).toBe(false);
    expect(movePicture(moved, 'two', 1)).toBe(moved);
  });

  it('splits and rolls without duplication, gaps or shrinking the project', () => {
    const split = splitPicture(clips, 81, 'new');
    expect(split[0].sourceOutFrame).toBe(81);
    expect(split[1].sourceInFrame).toBe(81);
    expect(splitPicture(clips, 96, 'duplicate')).toBe(clips);
    const adjusted = rollPicture(split, 0, 3);
    expect(adjusted[0].sourceOutFrame).toBe(84);
    expect(adjusted[1].sourceInFrame).toBe(84);
    expect(followsSource(adjusted)).toBe(true);
    expect(rollPicture(movePicture(clips, 'three', 0), 0, 2)[0]).toBe(clips[2]);
  });

  it('snaps only within the given frame distance', () => {
    expect(snapPictureFrame(97, [0, 96, 216], 3)).toBe(96);
    expect(snapPictureFrame(101, [0, 96, 216], 3)).toBe(101);
  });
  it('remaps captions to the moved clips and joins matching adjacent fragments', () => {
    const labels = ['A < B', 'B & C', 'C', 'D'].map((caption, index) => ({
      title: caption,
      caption,
      startFrame: clips[index].sourceInFrame,
      endFrame: clips[index].sourceOutFrame
    }));
    const fragments = splitPicture(movePicture(clips, 'two', 0), 1, 'fragment');
    const vtt = captionsFile(timelineCaptions(fragments, labels));
    expect(vtt).toContain('00:00:00.000 --> 00:00:05.000\nB &amp; C');
    expect(vtt).toContain('00:00:05.000 --> 00:00:09.000\nA &lt; B');
  });
  it('recognizes an already committed draft when only the revision and default fade fields differ', () => {
    const draft = {
      revision: 0,
      clips,
      markers: [{ frame: 6, label: 'Marker' }]
    };
    const saved = {
      ...draft,
      revision: 1,
      clips: clips.map((clip) => ({
        ...clip,
        fadeInFrames: null,
        fadeOutFrames: 0
      }))
    };
    expect(samePictureEdit(draft, saved)).toBe(true);
    expect(
      samePictureEdit(draft, {
        ...saved,
        clips: movePicture(saved.clips, 'one', 3)
      })
    ).toBe(false);
    expect(samePictureEdit(draft, { ...saved, markers: [] })).toBe(false);
    expect(samePictureEdit(draft, { ...saved, captionsEnabled: false })).toBe(
      false
    );
    expect(samePictureEdit(draft, { ...saved, captionsEnabled: true })).toBe(
      true
    );
  });

  it('imports SRT and VTT with project-frame timing and preserves manual line breaks', () => {
    const captions = parseCaptionFile(
      '1\n00:00:03,000 --> 00:00:05,000\n안녕\n서울\n'
    );
    expect(captions).toEqual([
      { startFrame: 72, endFrame: 120, text: '안녕\n서울' }
    ]);
    const vtt = captionsFile(captions);
    expect(parseCaptionFile(vtt)).toEqual(captions);
    expect(() =>
      parseCaptionFile(`${vtt}\n00:00:04.000 --> 00:00:06.000\n겹침`)
    ).toThrow(/겹치지 않게/);
    expect(
      samePictureEdit(
        { revision: 0, clips, markers: [] },
        { revision: 0, clips, markers: [], captions }
      )
    ).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import {
  captionsFile,
  followsSource,
  movePicture,
  movePictureRange,
  moveSelection,
  pictureAt,
  picturePositions,
  rollPicture,
  samePictureEdit,
  snapPictureFrame,
  splitPicture
} from '../shared/studio-timeline';

const clips = [
  { id: 'one', cutIndex: 0, sourceInFrame: 0, sourceOutFrame: 96 },
  { id: 'two', cutIndex: 1, sourceInFrame: 96, sourceOutFrame: 216 },
  { id: 'three', cutIndex: 2, sourceInFrame: 216, sourceOutFrame: 360 },
  { id: 'four', cutIndex: 3, sourceInFrame: 360, sourceOutFrame: 720 }
];

describe('picture timeline', () => {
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
    expect(captionsFile(fragments, labels)).toContain(
      '00:00:00.000 --> 00:00:05.000\nB &amp; C'
    );
    expect(captionsFile(fragments, labels)).toContain(
      '00:00:05.000 --> 00:00:09.000\nA &lt; B'
    );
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
  });
});

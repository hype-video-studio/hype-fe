import { describe, it, expect } from 'vitest';
import { conformAudio, waveFile, SPEECH_RATE } from '~/utils/device/audio';
import {
  timedCaptions,
  transcribeWindows,
  voiceWindow,
  placeCorrections
} from '~/utils/device/transcript';

describe('speech editing on the local 24 fps timeline', () => {
  it('keeps source trims, gaps and repetitions, normalizes peaks and clips at 30 s', () => {
    const samples = new Float32Array(SPEECH_RATE * 33);
    samples.fill(0.32, SPEECH_RATE, SPEECH_RATE * 2);
    const track = conformAudio(
      [samples, samples],
      [
        { startFrame: 48, sourceInFrame: 24, durationFrames: 24 },
        { startFrame: 708, sourceInFrame: 24, durationFrames: 48 }
      ]
    );
    expect(track).toHaveLength(SPEECH_RATE * 30);
    expect(track[SPEECH_RATE * 2 - 1]).toBe(0);
    expect(track[SPEECH_RATE * 2]).toBeCloseTo(0.92);
    expect(track[SPEECH_RATE * 3]).toBe(0);
    expect(track.at(-1)).toBeCloseTo(0.92);
    expect(conformAudio([samples], [])).toHaveLength(SPEECH_RATE * 30);
  });
  it('places audio on the edited clock and preserves phrases after 30 seconds', async () => {
    const source = new Float32Array(SPEECH_RATE * 2).fill(0.25);
    const late = conformAudio(
      [source],
      [{ startFrame: 31 * 24, sourceInFrame: 0, durationFrames: 48 }],
      32 * 24
    );
    expect(late).toHaveLength(SPEECH_RATE * 32);
    expect(late[31 * SPEECH_RATE - 1]).toBe(0);
    expect(late[31 * SPEECH_RATE]).toBeCloseTo(0.92);
    expect(conformAudio([source], [], 24)).toHaveLength(SPEECH_RATE);
    let consumed = 0;
    const data = await transcribeWindows(late, async (part) => {
      const offset = consumed / SPEECH_RATE;
      expect(part.length).toBeLessThanOrEqual(SPEECH_RATE * 30);
      consumed += part.length;
      return offset === 0
        ? { text: '첫 구간' }
        : {
            text: '끝',
            chunks: [{ text: '끝', timestamp: [31 - offset, null] }]
          };
    });
    expect(consumed).toBe(late.length);
    const cues = timedCaptions(data, 0, 32, 32 * 24);
    expect(cues.at(-1)).toEqual({ text: '끝', startFrame: 744, endFrame: 768 });
    expect(cues[0]!.endFrame).toBeLessThan(720);
  });
  it('does not invoke recognition for silence or a single transient', () => {
    expect(() => conformAudio([new Float32Array(16000)], [])).toThrow(
      '소리가 거의'
    );
    const click = new Float32Array(16000);
    click[0] = 0.8;
    expect(() => voiceWindow(click)).toThrow('말소리');
  });
  it('uses the offset of the spoken interval for the original clock', () => {
    const data = new Float32Array(SPEECH_RATE * 8);
    data.fill(0.1, 2 * SPEECH_RATE, 7 * SPEECH_RATE);
    const { offset, audio } = voiceWindow(data);
    expect(offset).toBeCloseTo(1.88);
    const cues = timedCaptions(
      {
        kind: 'speech',
        text: '원본',
        phrases: [
          { timestamp: [0.12, 2.5], text: ' 광안리 ' },
          { timestamp: [2.4, null], text: '다음 문장입니다' }
        ]
      },
      offset,
      audio.length / SPEECH_RATE
    );
    expect(cues[0]).toMatchObject({ text: '광안리', startFrame: 48 });
    expect(cues[1].startFrame).toBe(cues[0].endFrame);
    expect(cues[1].endFrame).toBeLessThanOrEqual(8 * 24);
  });
  it('only proposes known Hangul place spellings with one nearby syllable', () => {
    expect(
      placeCorrections('광알리에서 시작합니다.', ['광안리해수욕장'])
    ).toEqual([{ heard: '광알리', place: '광안리' }]);
    expect(placeCorrections('광안리에서', ['광안리'])).toEqual([]);
    expect(placeCorrections('광알리에서', [])).toEqual([]);
    expect(placeCorrections('광역시', ['광안리'])).toEqual([]);
  });
  it('splits long chunks and validates labels, missing times, and source bounds', () => {
    const text =
      '열차가 들어오는 소리를 들으며 역에서 한 걸음 걸어갑니다. 오늘부터 이 도시를 알아가는 여행이 시작돼요.';
    const cues = timedCaptions({ kind: 'speech', text, phrases: [] }, 21, 12);
    expect(cues.length).toBeGreaterThan(1);
    expect(cues[0].startFrame).toBe(21 * 24);
    expect(cues.at(-1)?.endFrame).toBe(720);
    expect(cues.map((c) => c.text).join(' ')).toBe(text);
    expect(() =>
      timedCaptions({ kind: 'speech', phrases: [], text: '[음악]' }, 0, 5)
    ).toThrow('대사');
    expect(() =>
      timedCaptions(
        { kind: 'speech', phrases: [], text: '단어가 '.repeat(20) },
        0,
        5
      )
    ).toThrow('대사');
  });
  it('produces valid little-endian PCM for a local review', async () => {
    const blob = waveFile(new Float32Array([-1, 0, 2]), 16000);
    const bytes = new DataView(await blob.arrayBuffer());
    expect(bytes.getUint32(24, true)).toBe(16000);
    expect(bytes.getUint32(40, true)).toBe(6);
    expect(bytes.getInt16(44, true)).toBe(-32767);
    expect(bytes.getInt16(48, true)).toBe(32767);
  });
});

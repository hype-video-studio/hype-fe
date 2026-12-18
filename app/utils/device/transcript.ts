import { EDITOR_FPS as fps, TOTAL_FRAMES } from '#shared/studio-audio';
import {
  normalizeCaptionTrack,
  type CaptionCue
} from '#shared/studio-timeline';
import { SPEECH_RATE } from './audio';
import type { Result } from './contract';

export function voiceWindow(samples: Float32Array) {
  const window = SPEECH_RATE / 50;
  const energy: number[] = [];
  for (let start = 0; start < samples.length; start += window) {
    let value = 0;
    for (let j = start; j < Math.min(start + window, samples.length); j++)
      value += samples[j] * samples[j];
    energy.push(Math.sqrt(value / window));
  }
  const threshold = Math.max(0.0015, Math.max(...energy) * 0.025);
  const first = energy.findIndex((x) => x >= threshold);
  const last = energy.findLastIndex((x) => x >= threshold);
  if (first < 0 || last - first < 6)
    throw Error('말소리를 찾지 못했어요. 다른 소리를 선택해 주세요.');
  const from = Math.max(0, (first - 6) * window);
  const audio = samples.slice(from, (last + 9) * window);
  return { audio, offset: from / SPEECH_RATE };
}

// Long single chunks use proportional timing; shorter Whisper segments keep
// their original clock. All edits pass through the existing timeline rules.
function readable(startFrame: number, endFrame: number, text: string) {
  const frames = endFrame - startFrame;
  const words = text.split(' ');
  const rows: string[] = [];
  let row = '';
  for (const word of words) {
    if (row && row.length + word.length >= 27) {
      rows.push(row);
      row = '';
    }
    row = row ? row + ' ' + word : word;
  }
  if (row) rows.push(row);
  if (rows.length < 2 || frames < rows.length * 10)
    return [{ startFrame, endFrame, text }];
  const total = rows.reduce((sum, item) => sum + item.length, 0);
  let count = 0,
    next = startFrame;
  return rows.map((content, i) => {
    count += content.length;
    const at = next;
    const max = endFrame - (rows.length - i - 1) * 10;
    next =
      i === rows.length - 1
        ? endFrame
        : Math.min(
            max,
            Math.max(at + 10, startFrame + Math.round((frames * count) / total))
          );
    return { startFrame: at, endFrame: next, text: content };
  });
}

export function timedCaptions(
  result: Extract<Result, { kind: 'speech' }>,
  offset: number,
  seconds: number
) {
  const phrases = result.phrases.length
    ? result.phrases
    : [{ text: result.text, timestamp: [0, seconds] }];
  const limit = Math.min(TOTAL_FRAMES, Math.round((seconds + offset) * fps));
  const start = Math.round(offset * fps);
  let cursor = start;
  const cues: CaptionCue[] = [];
  for (const [i, phrase] of phrases.entries()) {
    const text = phrase.text.replace(/\s+/g, ' ').trim();
    if (
      !text ||
      /^[♪♫….\s-]+$|^[[(](?:음악|박수|music|silence)[\])]$/i.test(text)
    )
      continue;
    const [a, b] = phrase.timestamp;
    const begin =
      a === null ? cursor : Math.max(cursor, Math.round((offset + a) * fps));
    const end = b ?? phrases[i + 1]?.timestamp[0] ?? seconds;
    const finish = Math.min(limit, Math.round((offset + end) * fps));
    if (!Number.isFinite(begin) || !Number.isFinite(finish) || finish <= begin)
      continue;
    if (/(.{3,24})\1{4,}/.test(text)) continue;
    cues.push(...readable(begin, finish, text));
    cursor = finish;
  }
  if (!cues.length)
    throw Error(
      '대사를 인식하지 못했어요. 언어를 확인하거나 말소리가 더 선명한 파일로 시도해 주세요.'
    );
  return normalizeCaptionTrack(cues);
}

// Only suggest a spelling provided by this project. A one-syllable match
// shares its initial and vowel, e.g. 광알리 → 광안리. Never rewrite silently.
export function placeCorrections(text: string, places: string[]) {
  const candidates = new Set<string>();
  for (const place of places) {
    for (const name of place.match(/[가-힣]{3,16}/gu) ?? []) {
      candidates.add(name);
      const shorter = name
        .replace(
          /(?:해수욕장|전망대|산책로|해변|공원|해안도로|바닷가|거리)$/,
          ''
        )
        .trim();
      if (shorter.length >= 3) candidates.add(shorter);
    }
  }
  const suggestions: { heard: string; place: string }[] = [];
  for (const place of candidates) {
    if (text.includes(place)) continue;
    for (let n = 0; n <= text.length - place.length; n++) {
      const heard = text.slice(n, n + place.length);
      if (!/^[가-힣]+$/.test(heard) || candidates.has(heard)) continue;
      let count = 0;
      for (let i = 0; i < place.length; i++) {
        if (place[i] === heard[i]) continue;
        const base = (char: string) =>
          Math.floor((char.charCodeAt(0) - 0xac00) / 28);
        if (base(place[i]) !== base(heard[i])) {
          count = 2;
          break;
        }
        count++;
      }
      if (count === 1 && !suggestions.some((s) => s.heard === heard)) {
        suggestions.push({ heard, place });
        break;
      }
    }
  }
  return suggestions.slice(0, 3);
}

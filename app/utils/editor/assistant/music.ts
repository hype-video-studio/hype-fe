import {
  audioTrack,
  canPlace,
  endFrame,
  type AudioClip
} from '#shared/studio-audio';
import type { EditAction, FrameRange } from '#shared/edit-assistant';
import { overlaps, seconds, type EditContext } from './context';

export function musicTargets(
  { audio, selectedAudio, media }: EditContext,
  range: FrameRange,
  voiceOnly = false
) {
  const voices = new Set(
    media
      .filter((m) => /^내레이션 · (여성|남성) [1-5]\.wav$/.test(m.name))
      .map((m) => m.id)
  );
  const hits = audio.clips.filter(
    (c) =>
      voices.has(c.mediaId) === voiceOnly &&
      overlaps({ start: c.startFrame, end: endFrame(c) }, range)
  );
  if (!hits.length && voiceOnly)
    throw Error(
      '이 구간에 만든 내레이션이 없어요. 자막이나 장면 제목으로 먼저 내레이션을 만들어 주세요.'
    );
  if (!hits.length)
    throw Error(
      audio.clips.length
        ? '이 구간에는 음악이 없어요. 음악이 나오는 구간을 알려 주세요.'
        : '아직 배경음악이 없어요. 타임라인에서 음악 ＋를 눌러 곡을 먼저 추가해 주세요.'
    );
  const tracks = new Set(hits.map(audioTrack));
  if (tracks.size === 1) return hits;
  const selected = hits.find((c) => c.id === selectedAudio);
  if (!selected)
    throw Error(
      '음악이 두 줄에 있어요. 타임라인에서 바꿀 곡을 먼저 선택해 주세요.'
    );
  return hits.filter((c) => audioTrack(c) === audioTrack(selected));
}

// Keep each untouched portion on its original source clock. Never restart a song at a cut.
function splitAt(clip: AudioClip, frame: number, id: () => string) {
  const offset = frame - clip.startFrame;
  if (offset <= 0 || offset >= clip.durationFrames) return [clip];
  if (
    offset < (clip.fadeInFrames ?? 0) ||
    clip.durationFrames - offset < (clip.fadeOutFrames ?? 0)
  )
    throw Error(
      '음악이 점점 커지거나 작아지는 구간과 겹쳐요. 타임라인에서 길이를 먼저 조정해 주세요.'
    );
  return [
    { ...clip, durationFrames: offset, fadeOutFrames: 0 },
    {
      ...clip,
      id: id(),
      startFrame: frame,
      sourceInFrame: clip.sourceInFrame + offset,
      durationFrames: clip.durationFrames - offset,
      fadeInFrames: 0
    }
  ];
}

export function editMusic(
  context: EditContext,
  action: EditAction & { voiceOnly?: boolean },
  id: () => string
) {
  const { kind, start, end, value } = action;
  const { audio, media } = context;
  const hits = musicTargets(context, action, action.voiceOnly);
  const isVolume = kind === 'VOLUME',
    isMute = kind === 'MUTE';
  const max = isVolume ? 100 : isMute ? 1 : end - start;
  if (value === null || !Number.isInteger(value) || value < 0 || value > max)
    throw Error(
      isVolume
        ? '음악 크기는 0%에서 100% 사이로 정해 주세요.'
        : '음악 효과의 길이를 확인해 주세요.'
    );
  const edge = kind === 'MUSIC_IN' ? 'fadeInFrames' : 'fadeOutFrames';
  if (!isVolume && !isMute && hits.length > 1) {
    hits.sort((a, b) => a.startFrame - b.startFrame);
    const boundary = kind === 'MUSIC_IN' ? hits[0]! : hits.at(-1)!;
    hits.splice(0, hits.length, boundary);
  }
  const label = (c: AudioClip) =>
    isVolume
      ? c.muted
        ? '음소거'
        : c.volume + '%'
      : isMute
        ? c.muted
          ? '꺼짐'
          : '켜짐'
        : seconds(c[edge] ?? 0);
  const before = [...new Set(hits.map(label))].join(' · ');
  const clips = audio.clips.flatMap((clip) => {
    if (!hits.includes(clip)) return [clip];
    if (
      (isVolume && clip.volume === value && !clip.muted) ||
      (isMute && clip.muted === Boolean(value))
    )
      return [clip];
    return splitAt(clip, start, id)
      .flatMap((c) => splitAt(c, end, id))
      .map((c) => {
        if (c.startFrame < start || endFrame(c) > end) return c;
        if (isVolume) return { ...c, volume: value, muted: false };
        if (isMute) return { ...c, muted: Boolean(value) };
        if ((c[edge] ?? 0) === value) return c;
        const next = { ...c, [edge]: value };
        if (
          (next.fadeInFrames ?? 0) + (next.fadeOutFrames ?? 0) >
          c.durationFrames
        )
          throw Error(
            '음악 효과가 서로 겹쳐요. 더 짧은 시간으로 요청해 주세요.'
          );
        return next;
      });
  });
  if (clips.length > 12)
    throw Error(
      '음악 구간은 12개까지 만들 수 있어요. 더 넓은 구간을 골라 주세요.'
    );
  if (
    clips.some(
      (c) =>
        !canPlace(
          c,
          clips,
          media.find((m) => m.id === c.mediaId)?.durationFrames ?? 0,
          context.picture.durationFrames
        )
    )
  )
    throw Error(
      '음악 길이 또는 위치가 바뀌었어요. 타임라인에서 확인해 주세요.'
    );
  const after = isVolume
    ? value + '%'
    : isMute
      ? value
        ? '꺼짐'
        : '켜짐'
      : seconds(value);
  const title = isVolume
    ? '배경음악 크기'
    : isMute
      ? '배경음악'
      : kind === 'MUSIC_IN'
        ? '점점 커지는 음악'
        : '점점 작아지는 음악';
  return {
    audio: { ...audio, clips },
    title: action.voiceOnly
      ? title.replace(/배경음악|음악/, '내레이션')
      : title,
    before,
    after,
    track: audioTrack(hits[0]!)
  };
}

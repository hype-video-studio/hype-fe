import { isTextCard } from '#shared/studio';
import type { CaptionCue } from '../../shared/studio-timeline';
import type { VisualClip } from '../../shared/studio-visual';
import type { Script, ScriptCut } from '../../shared/studio';
import {
  picturePositions,
  playbackOffset,
  type PictureClip
} from '../../shared/studio-timeline';
import {
  EDITOR_FPS,
  TOTAL_FRAMES,
  endFrame,
  type Arrangement,
  type AudioMedia
} from '../../shared/studio-audio';

export function timeSpan(start: number, end: number) {
  const seconds = (frame: number) => Number((frame / EDITOR_FPS).toFixed(2));
  return `${seconds(start)}–${seconds(end)}초`;
}

type Range = { start: number; end: number };
export function locationRanges(
  cuts: Pick<ScriptCut, 'sourceSound' | 'startSecond' | 'endSecond'>[],
  clips: PictureClip[]
): Range[] {
  const recorded = cuts
    .filter((c) => c.sourceSound)
    .map((c) => ({
      start: c.startSecond * EDITOR_FPS,
      end: c.endSecond * EDITOR_FPS
    }));
  if (!clips.length) return recorded;
  const ranges: Range[] = [];
  for (const { clip, startFrame } of picturePositions(clips)) {
    for (const sound of recorded) {
      const begin = Math.max(clip.sourceInFrame, sound.start);
      const until = Math.min(clip.sourceOutFrame, sound.end);
      if (begin >= until) continue;
      const start = startFrame + playbackOffset(clip, begin);
      const end = startFrame + playbackOffset(clip, until);
      const last = ranges.at(-1);
      if (last?.end === start) last.end = end;
      else ranges.push({ start, end });
    }
  }
  return ranges;
}

export function describeMix(
  edit: Arrangement,
  assets: AudioMedia[],
  sourceHasMusic: boolean,
  recorded?: Range[],
  frames = TOTAL_FRAMES
) {
  const source =
    sourceHasMusic && edit.keepOriginal
      ? (recorded ?? [{ start: 0, end: frames }])
      : [];
  const original = source.length > 0;
  const tracks = [...edit.clips]
    .sort((a, b) => a.startFrame - b.startFrame)
    .map((clip) => ({
      id: clip.id,
      name:
        assets.find((item) => item.id === clip.mediaId)?.name ?? '추가 음악',
      start: clip.startFrame,
      end: endFrame(clip),
      volume: clip.muted ? 0 : clip.volume
    }));
  const audible = tracks.filter((t) => t.volume > 0);
  const playing = [...audible, ...source];
  const edges = [
    ...new Set([0, frames, ...playing.flatMap((t) => [t.start, t.end])])
  ].sort((a, b) => a - b);
  // Boundaries are exclusive on the right, so adjacent fade points never create spurious gaps.
  function regions(match: (count: number) => boolean) {
    const runs: { start: number; end: number }[] = [];
    for (let i = 1; i < edges.length; i++) {
      const start = edges[i - 1]!,
        end = edges[i]!;
      const count = playing.filter(
        (t) => t.start <= start && start < t.end
      ).length;
      if (!match(count)) continue;
      const previous = runs.at(-1);
      if (previous?.end === start) previous.end = end;
      else runs.push({ start, end });
    }
    return runs.map((r) => timeSpan(r.start, r.end));
  }
  return {
    original,
    location: recorded ? source.map((t) => timeSpan(t.start, t.end)) : [],
    tracks,
    active: audible.length,
    silent: !original && !audible.length,
    gaps: regions((n) => n === 0),
    overlaps: regions((n) => n > 1)
  };
}

export function projectCredits(script: Script | null) {
  const lines = new Set<string>();
  let sample = false;
  for (const cut of script?.cuts ?? []) {
    const photo = cut.photo;
    if (!photo?.sourceUrl || photo.origin === 'UPLOAD' || isTextCard(photo.url))
      continue;
    if (photo.sourceUrl === '/edit/gyeongju-credits.txt') {
      sample = true;
      continue;
    }
    const urls = [
      ...new Set(
        [photo.sourceUrl, photo.licenseUrl].filter(
          (u) => u?.startsWith('https://') || u?.startsWith('http://')
        )
      )
    ];
    lines.add(
      [
        cut.place || cut.title,
        [photo.credit, photo.license].filter(Boolean).join(' · '),
        ...urls
      ]
        .filter(Boolean)
        .join('\n')
    );
  }
  return { sample, items: [...lines] };
}

export type LayoutNote = { frame: number; end: number; reason: string };
export function inspectLayout(
  cues: CaptionCue[],
  layers: VisualClip[],
  sourceLabels: boolean
) {
  const notes: LayoutNote[] = [];
  for (const cue of cues) {
    // Estimate line breaks for the 588px text area. The encoder uses the actual font metrics.
    const rows = cue.text.split('\n').reduce((n, line) => {
      const width = Array.from(line).reduce(
        (sum, ch) => sum + (ch.charCodeAt(0) < 128 ? 0.55 : 1),
        0
      );
      return n + Math.ceil(width / 19);
    }, 0);
    if (rows >= 3) {
      const overlaps = layers.filter(
        (l) =>
          l.corner?.startsWith('BOTTOM') &&
          l.layer === 'OVERLAY' &&
          l.startFrame < cue.endFrame &&
          l.startFrame + l.durationFrames > cue.startFrame
      );
      if (!overlaps.length)
        notes.push({
          frame: cue.startFrame,
          end: cue.endFrame,
          reason: '자막이 길어요. 줄 수와 읽을 시간을 확인해 주세요.'
        });
      for (const layer of overlaps)
        notes.push({
          frame: Math.max(cue.startFrame, layer.startFrame),
          end: Math.min(cue.endFrame, layer.startFrame + layer.durationFrames),
          reason: '긴 자막과 아래쪽 미디어가 겹칠 수 있어요.'
        });
    }
  }
  for (const layer of layers) {
    if (layer.layer !== 'OVERLAY') continue;
    const start = layer.startFrame,
      end = layer.startFrame + layer.durationFrames;
    if (!layer.corner || (sourceLabels && layer.corner === 'TOP_RIGHT'))
      notes.push({
        frame: start,
        end,
        reason: '오른쪽 위 미디어가 원본의 장소명을 가리는지 확인해 주세요.'
      });
    else if (
      layer.size === 'LARGE' &&
      sourceLabels &&
      (start < 36 || end > 648)
    )
      notes.push({
        frame: start < 36 ? start : Math.max(start, 648),
        end: start < 36 ? Math.min(end, 36) : end,
        reason: '큰 미디어가 원본의 제목을 가리는지 확인해 주세요.'
      });
  }
  return notes.sort((a, b) => a.frame - b.frame);
}

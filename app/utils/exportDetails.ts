import type { Script, ScriptCut } from '../../shared/studio';
import {
  picturePositions,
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
      const start = startFrame + begin - clip.sourceInFrame;
      const end = start + until - begin;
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
  recorded?: Range[]
) {
  const source =
    sourceHasMusic && edit.keepOriginal
      ? (recorded ?? [{ start: 0, end: TOTAL_FRAMES }])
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
    ...new Set([0, TOTAL_FRAMES, ...playing.flatMap((t) => [t.start, t.end])])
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
    if (
      !photo?.sourceUrl ||
      photo.origin === 'UPLOAD' ||
      photo.url.startsWith('urn:hype:card:')
    )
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

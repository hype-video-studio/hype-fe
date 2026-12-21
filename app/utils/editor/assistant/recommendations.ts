import { editAction, type EditAction } from '#shared/edit-assistant';
import { EDITOR_FPS as fps, endFrame } from '#shared/studio-audio';
import { cues, overlaps, scenes, whole, type EditContext } from './context';

// A first edit can use the project's own writing. No speech or scene recognition is implied.
function titles(ctx: EditContext, opening: boolean) {
  const cuts = scenes(ctx);
  const existing = cues(ctx);
  const result: EditAction[] = [];
  for (const cut of opening ? cuts.slice(0, 1) : cuts) {
    const text = ((opening && ctx.title) || cut.title).trim();
    const range = {
      start: cut.start,
      end: Math.min(cut.end, cut.start + fps * 3)
    };
    if (
      !text ||
      range.end - range.start < fps ||
      existing.some((c) =>
        overlaps(range, { start: c.startFrame, end: c.endFrame })
      )
    )
      continue;
    result.push(editAction('CAPTION', range, null, text));
  }
  if (result.length > 8)
    throw Error('한 번에 8개까지 제안할 수 있어요. 장면을 나눠서 알려 주세요.');
  return result;
}

function softenEdges(ctx: EditContext) {
  const cuts = scenes(ctx);
  const first = cuts[0]!;
  const last = cuts.at(-1)!;
  const opening = ctx.picture.clips[0]!;
  const closing = ctx.picture.clips.at(-1)!;
  const actions: EditAction[] = [];
  if (
    !opening.fadeInFrames &&
    first.end - first.start > fps + (opening.fadeOutFrames ?? 0)
  )
    actions.push(editAction('FADE_IN', first, fps / 2));
  if (
    !closing.fadeOutFrames &&
    last.end - last.start > fps * 2 + (closing.fadeInFrames ?? 0)
  )
    actions.push(editAction('FADE_OUT', last, fps));
  const ending = ctx.audio.clips.filter((c) => endFrame(c) === whole.end);
  const song = ending[0];
  if (
    song &&
    ending.length === 1 &&
    !song.muted &&
    song.volume &&
    !song.fadeOutFrames &&
    song.durationFrames >= 2 * fps + (song.fadeInFrames ?? 0)
  )
    actions.push(
      editAction(
        'MUSIC_OUT',
        { start: song.startFrame, end: whole.end },
        2 * fps
      )
    );
  return actions;
}

export function recommendations(
  s: string,
  ctx: EditContext
): EditAction[] | undefined {
  if (
    /(?:장면|컷)(?:마다|별로|별|마다각각)|(?:모든|각)(?:장면|컷)/.test(s) &&
    /자막|제목/.test(s) &&
    /넣|달아|만들|추천|붙여|보여/.test(s) &&
    !/음악|크기|색상|번역|음성|인식|삭제|지워|꺼|옮겨|줄여/.test(s)
  ) {
    const changes = titles(ctx, false);
    if (!changes.length)
      throw Error(
        '장면 첫 부분에 자막이 있거나 너무 짧아요. 바꿀 장면과 문구를 알려 주세요.'
      );
    return changes;
  }
  if (
    /^(?:(?:이)?(?:영상|동영상|전체|시작과끝)(?:을|를|적으로)?|한번|좀|조금|일단|알아서|보기좋게|예쁘게|자연스럽게|깔끔하게|부드럽게|멋지게|잘|기본으로)*(?:다듬어|손봐|편집해|정리해)(?:주세요|줘요?|주라|봐|줄래요?)?$/.test(
      s
    )
  ) {
    const changes = [
      ...(ctx.picture.captionsEnabled === false || /시작과끝/.test(s)
        ? []
        : titles(ctx, true)),
      ...softenEdges(ctx)
    ];
    if (!changes.length)
      throw Error(
        '이미 영상의 시작과 끝에 효과가 있어요. 원하는 자막이나 음악 크기를 알려 주세요.'
      );
    return changes;
  }
}

import {
  editAction,
  type EditAction,
  type FrameRange
} from '#shared/edit-assistant';
import { EDITOR_FPS as fps, TOTAL_FRAMES } from '#shared/studio-audio';
import { at, cues, scenes, whole, type EditContext } from './context';
import { musicTargets } from './music';
import { mediaRequest } from './media';
import { timingRequest } from './timing';
import type { Operation } from './operation';
import { recommendations } from './recommendations';

// Match short navigation commands separately. Words inside a caption must never trigger a command.
const controls = {
  apply:
    /^(?:(?:응|네|좋아|그래)?(?:이대로|그대로|전부|모두|다|선택한것만)?(?:적용|반영|확정)(?:시켜|해)?|좋아|오케이)$/,
  cancel: /^(?:취소|됐어|아니|변경취소|제안취소|취소해|그만|없던일로)$/,
  undo: /^(?:방금(?:한거|것|걸|거)?|마지막변경)?(?:실행취소|되돌려|되돌리기|돌려놔|원래대로|이전으로|undo)$/,
  redo: /^(?:다시실행|다시해|재실행|redo)$/,
  before: /^(?:바꾸기전|변경전|수정전|원래영상)(?:으로|보기|보여)?$/,
  after: /^(?:변경후|바꾼후|수정후|제안한대로)(?:으로|보기|보여)?$/,
  preview:
    /^(?:바꾼부분|여기|선택한구간|구간)?(?:미리보기|미리봐|미리보자|미리보여|미리들려|구간재생|비교)(?:해)?$/,
  play: /^(?:영상|동영상|다시|계속)?(?:재생|틀어|플레이|시작)(?:해)?$/,
  loop: /^(?:이|현재|지금|여기)?(?:장면|컷|씬)?(?:만|을|를)?(?:반복재생|반복|계속틀어|루프)(?:해|켜)?$/,
  mutePreview: /^(?:미리보기|재생)?(?:소리)?(?:음소거|무음|소리꺼)(?:해)?$/,
  unmutePreview:
    /^(?:미리보기|재생)?(?:소리)?(?:음소거해제|소리켜|무음해제)(?:해)?$/,
  getCaptions:
    /^(?:편집)?(?:자막(?:파일)?(?:vtt)?|vtt(?:자막)?)(?:을|를|로)?(?:받기|받아|저장|다운로드|내려받기|내보내기)(?:해)?$/,
  pause:
    /^(?:영상|재생|반복재생|반복|루프)?(?:잠깐)?(?:꺼|멈춰|멈추기|정지|일시정지|중지|스톱|멈춰봐)(?:해)?$/,
  save: /^(?:편집|지금|여기까지|변경사항|변경|프로젝트|현재상태)?(?:을|를)?저장(?:해|하기)?$/,
  export:
    /^(?:완성한|편집한)?(?:영상|파일|mp4|완성본|결과물)?(?:을|를|로)?(?:다운로드|내보내기|내보내|받기|저장|뽑아)(?:해)?$/,
  help: /^(?:도움말|안녕|예시|예제|시작하기|뭐할수있어|어떻게해|사용법|뭘할수있어|추천|뭐부터할까)(?:보여|알려|해)?$/,
  guidesOn: /^(?:글자영역|안전선|가이드)(?:선)?(?:켜|표시|보여|열어)(?:해)?$/,
  guidesOff: /^(?:글자영역|안전선|가이드)(?:선)?(?:꺼|숨겨|닫아)$/,
  zoomIn: /^(?:타임라인)?(?:확대|키워|크게|줌인)(?:해)?$/,
  zoomOut: /^(?:타임라인)?(?:축소|줄여|작게|줌아웃)(?:해)?$/,
  snapOn: /^(?:타임라인)?(?:스냅|자석|자동정렬)(?:켜|활성화)$/,
  snapOff: /^(?:타임라인)?(?:스냅|자석|자동정렬)(?:꺼|해제)$/,
  caption: /^(?:자막|자동자막|음성인식|자막파일|자막편집|자막설정)$/,
  audio:
    /^(?:음악|배경음악|노래|음악추가|음악설정|음악편집|오디오|음악올리기|음악업로드)$/,
  visual:
    /^(?:사진|내미디어|이미지|미디어추가|사진추가|영상추가|파일올리기|사진업로드)$/,
  timeline: /^(?:타임라인|직접편집|컷도구)$/,
  script: /^(?:대본|영상대본|원본대본)$/,
  viewer: /^(?:뷰어|영상보기|미리보기화면)$/,
  cut: /^(?:컷|장면목록|컷목록|장면|미디어)$/
};
export type Control = keyof typeof controls;
export function controlFor(input: string): Control | undefined {
  const compact = input
    .toLowerCase()
    .replace(/[\s.!?~]/g, '')
    .replace(/(?:주세요|줘요?|줄래요?|주실래요?|해줘요?|요)$/, '');
  for (const key of Object.keys(controls) as Control[]) {
    const name = [
      'caption',
      'audio',
      'visual',
      'viewer',
      'timeline',
      'script',
      'cut'
    ].includes(key)
      ? compact.replace(
          /(?:탭|창|패널|화면)?(?:을|를|으로|로)?(?:열어|가자|가|보기|보여|띄워|이동해|이동|펴|켜봐)$/,
          ''
        )
      : compact;
    if (controls[key].test(name)) return key;
  }
}

const frames = (number: string) => Math.round(Number(number) * fps);
const ordinals = [
  '첫',
  '두',
  '세',
  '네',
  '다섯',
  '여섯',
  '일곱',
  '여덟',
  '아홉',
  '열'
];
const ordinal =
  /(첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열)(?:번째|번|째)|첫(?=장면|컷|부분|씬|자막)|(\d+)(?:번째|번(?!째)|(?=컷|장면|씬))|(?:컷|장면|씬)(\d+)(?!초|%)/;
const music = /배경음|브금|음악|음량|볼륨|bgm|노래|반주|사운드트랙/;
const subtitle = /자막|문구|멘트|글씨|글자|텍스트|카피|캡션/;
const source =
  /현장음|원본(?:소리|음성|음향)?|원래소리|주변소리|말소리|목소리|대사/;
const lower =
  /줄(?!래|수)|낮|작게|작아|잔잔|조용|약하게|너무(?:크|커|시끄)|시끄|덜크|살짝만|묻혀/;
const louder = /올려|높|키워|크게|더커|더크|강하게|너무작|잘안들/;
const turnOff = /음소거|빼|빼고|끄|꺼|숨|지워|제거|없애|삭제|안나오|안보이/;
const turnOn =
  /켜|켜고|들리게|살려|복구|다시보|보여|활성화|표시|음소거해제|넣어/;

function sceneFor(s: string, ctx: EditContext) {
  const cuts = scenes(ctx);
  const index = cuts.findIndex((c) => ctx.frame < c.end);
  const matched = s.match(ordinal);
  let target = index;
  if (matched)
    target =
      matched[2] || matched[3]
        ? Number(matched[2] || matched[3]) - 1
        : ordinals.indexOf(matched[1] || '첫');
  else if (/마지막|끝장면|엔딩|후반/.test(s)) target = cuts.length - 1;
  else if (/다음(?:컷|장면|씬)/.test(s)) target = index + 1;
  else if (/이전(?:컷|장면|씬)|앞장면/.test(s)) target = index - 1;
  else if (/처음|시작|도입|오프닝|전반|첫컷/.test(s)) target = 0;
  const cut = cuts[target];
  if (!cut)
    throw Error(
      `지금은 장면이 ${cuts.length}개예요. 1번부터 ${cuts.length}번 사이에서 골라 주세요.`
    );
  return cut;
}

function scopeFor(
  s: string,
  ctx: EditContext,
  defaultAll: boolean
): FrameRange {
  const duration = s.match(
    /(\d+(?:\.\d+)?)초(?:에서|부터|에)(\d+(?:\.\d+)?)초(?:간|동안)/
  );
  if (duration) {
    const start = frames(duration[1]!);
    return { start, end: start + frames(duration[2]!) };
  }
  const between = s.match(
    /(\d+(?:\.\d+)?)초?(?:부터|에서|~|–|-)(\d+(?:\.\d+)?)초/
  );
  if (/\d+(?:번|컷)?(?:~|부터|–|-)(?:\d+)(?:번|컷)/.test(s))
    throw Error(
      '장면 범위는 초 단위로 알려 주세요. 예를 들어 “5초부터 10초까지”라고 적어 주세요.'
    );
  if (between) return { start: frames(between[1]!), end: frames(between[2]!) };
  const edge = s.match(/(첫|마지막|끝|앞|뒤|초반|처음)(\d+(?:\.\d+)?)초/);
  if (edge) {
    const length = frames(edge[2]!);
    return /마지막|뒤|끝/.test(edge[1]!)
      ? { start: TOTAL_FRAMES - length, end: TOTAL_FRAMES }
      : { start: 0, end: length };
  }
  const from = s.match(/(\d+(?:\.\d+)?)초(부터|까지|동안|에서|에)/);
  if (from) {
    const n = frames(from[1]!);
    if (from[2] === '까지') return { start: 0, end: n };
    if (from[2] === '동안') return { start: ctx.frame, end: ctx.frame + n };
    return {
      start: n,
      end:
        from[2] === '부터'
          ? TOTAL_FRAMES
          : (scenes(ctx).find((c) => n < c.end)?.end ?? TOTAL_FRAMES)
    };
  }
  if (/전체|모든|전부|영상내내|처음부터끝/.test(s)) return whole;
  if (
    ordinal.test(s) ||
    /장면|컷|씬|여기|지금|현재|마지막|엔딩|후반|전반|오프닝|도입/.test(s)
  )
    return sceneFor(s, ctx);
  if (!defaultAll) {
    const cue = cues(ctx).find(
      (c) => c.startFrame <= ctx.frame && ctx.frame < c.endFrame
    );
    return cue
      ? { start: cue.startFrame, end: cue.endFrame }
      : sceneFor(s, ctx);
  }
  return whole;
}

function pointFor(s: string, ctx: EditContext) {
  if (/^(?:다음|이전|앞|뒤)(?:한|1)?프레임/.test(s))
    return ctx.frame + (/이전|뒤/.test(s) ? -1 : 1);
  const code = s
    .replace(/^00:(?=\d+:\d+:\d+)/, '')
    .match(/(\d+):(\d+)(?::(\d+))?/);
  if (code && (Number(code[2]) >= 60 || Number(code[3] ?? 0) >= fps))
    throw Error(
      '시간은 분:초 또는 분:초:프레임 순서로, 프레임은 00~23으로 적어 주세요.'
    );
  if (code)
    return (
      (Number(code[1]) * 60 + Number(code[2])) * fps + Number(code[3] ?? 0)
    );
  const move = s.match(/(\d+(?:\.\d+)?|한|두|세)(초|프레임|칸)/);
  if (move) {
    const amount =
      ({ 한: 1, 두: 2, 세: 3 } as Record<string, number>)[move[1]!] ??
      Number(move[1]);
    const delta = Math.round(amount * (move[2] === '초' ? fps : 1));
    if (/뒤로|이전|되감|왼쪽|초전/.test(s)) return ctx.frame - delta;
    if (/앞으로|오른쪽|초후|넘겨|다음/.test(s)) return ctx.frame + delta;
    return delta;
  }
  if (/맨끝|끝으로/.test(s)) return TOTAL_FRAMES - 1;
  return /컷|장면|씬|번|처음|마지막|시작|엔딩/.test(s)
    ? sceneFor(s, ctx).start
    : ctx.frame;
}

export class NeedCaption extends Error {
  constructor(
    public range: FrameRange,
    private actions: Operation[]
  ) {
    super('어떤 문구를 넣을까요? 아래에 자막으로 쓸 말만 적어 주세요.');
  }
  answer(text: string) {
    return this.actions.map((a) =>
      a.kind === 'CAPTION' && a.text === null ? { ...a, text } : a
    );
  }
}

function musicEdit(
  s: string,
  ctx: EditContext,
  inherited?: FrameRange
): EditAction[] {
  let range = inherited ?? scopeFor(s, ctx, true);
  const explicit = s.match(/(-?\d+(?:\.\d+)?)(?:%|퍼센트|프로)/);
  const fade = s.match(
    /페이드(인|아웃)|(?:천천히|서서히|점점|자연스럽게|부드럽게).*(사라|작아|줄|끝|마무리|꺼|커지|시작|나오)/
  );
  if (fade) {
    if (
      /(?:마지막|처음|앞|뒤|첫|끝)?\d+(?:\.\d+)?초(?:간|동안)?/.test(s) &&
      !/장면|컷|부터|까지/.test(s)
    )
      range = whole;
    const incoming = fade[1] === '인' || /커지|시작|나오/.test(fade[2] ?? '');
    const length = s.match(/(\d+(?:\.\d+)?)초/)?.[1];
    return [
      editAction(
        incoming ? 'MUSIC_IN' : 'MUSIC_OUT',
        range,
        length ? frames(length) : Math.round(1.5 * fps)
      )
    ];
  }
  if (
    !explicit &&
    (turnOn.test(s) || turnOff.test(s)) &&
    !lower.test(s) &&
    !louder.test(s)
  )
    return [editAction('MUTE', range, turnOn.test(s) ? 0 : 1)];
  const targets = musicTargets(ctx, range);
  const volumes = new Set(targets.map((c) => c.volume));
  const absolute =
    explicit &&
    (!/(?:%|퍼센트|프로)(?:만큼|만|더)/.test(s) ||
      /(?:%|퍼센트|프로)(?:로|까지)/.test(s));
  if (explicit && Number(explicit[1]) < 0)
    throw Error('음악 크기는 0%에서 100% 사이로 정해 주세요.');
  if (absolute) return [editAction('VOLUME', range, Number(explicit[1]))];
  if (!lower.test(s) && !louder.test(s) && !/절반|반으로/.test(s)) return [];
  if (targets.some((c) => c.muted))
    throw Error('음소거된 음악이 있어요. 켜려면 “음악을 켜 줘”라고 해 주세요.');
  if (volumes.size > 1)
    throw Error(
      '구간마다 음악 크기가 달라요. 원하는 크기를 “음악 20%로”처럼 알려 주세요.'
    );
  const volume = targets[0]!.volume;
  const step = explicit
    ? Number(explicit[1])
    : /많이|확실히|훨씬/.test(s)
      ? 20
      : /약간|조금|살짝/.test(s)
        ? 5
        : 10;
  const next = /절반|반으로/.test(s)
    ? Math.round(volume / 2)
    : volume + (lower.test(s) ? -step : step);
  return [editAction('VOLUME', range, Math.max(0, Math.min(100, next)))];
}
function clause(
  raw: string,
  quoted: string | undefined,
  ctx: EditContext,
  inherited?: FrameRange
): Operation[] {
  const s = raw
    .toLowerCase()
    .replace(/[\s?!。]/g, '')
    .replace(
      /(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)초/g,
      (_, word: string) =>
        String(word === '한' ? 1 : ordinals.indexOf(word) + 1) + '초'
    );
  if (
    /하지마|말고|않게|않아|취소|기존대로|필요없|지말|그만|아니라|아닌|안바|지마/.test(
      s
    )
  )
    return [];
  if (quoted === undefined) {
    const timing = timingRequest(
      s,
      ctx,
      () => pointFor(s, ctx),
      () => sceneFor(s, ctx)
    );
    if (timing) return [timing];
    const placement = mediaRequest(
      s,
      ctx,
      (words) => inherited ?? scopeFor(words, ctx, true)
    );
    if (placement) return placement;
    const suggested = recommendations(s, ctx);
    if (suggested) return suggested;
  }
  if (
    quoted === undefined &&
    (/^(?:00:)?\d{1,2}:\d\d(?::\d\d)?$/.test(s) ||
      /^(?:다음|이전|앞|뒤)(?:한|1)?프레임(?:으로|보여줘|가줘)?$/.test(s))
  )
    return [editAction('SEEK', at(pointFor(s, ctx)))];
  if (quoted === undefined && /이동|보여|가줘|틀어/.test(s)) {
    const title = s.replace(
      /(?:장면|컷)?(?:으로|로)?(?:이동해?|보여|가|틀어)(?:줘요?|주세요)?$/,
      ''
    );
    const matches = scenes(ctx).filter(
      (c) => c.title.replace(/\s/g, '').toLowerCase() === title
    );
    if (matches.length > 1)
      throw Error('같은 제목의 장면이 여러 개예요. 장면 번호로 알려 주세요.');
    if (matches[0]) return [editAction('SEEK', at(matches[0].start))];
  }
  if (/마커|책갈피/.test(s) && /지워|제거|없애|빼|삭제|옮겨|이동/.test(s))
    return [];
  if (/표시해둬|마커|책갈피|표시남겨|표시해놔/.test(s))
    return [
      editAction('MARKER', at(pointFor(s, ctx)), null, quoted || '확인할 부분')
    ];
  if (subtitle.test(s) || quoted !== undefined) {
    if (
      /크기|색상|색깔|글꼴|폰트|위치|크게|작게|위로|아래로/.test(s) &&
      !quoted
    )
      return [];
    const range = inherited ?? scopeFor(s, ctx, false);
    if (quoted !== undefined)
      return [editAction('CAPTION', range, null, quoted)];
    if (turnOff.test(s) && !/다시|해제/.test(s)) {
      if (!/장면|컷|초|번|현재|지금|여기|삭제|지워/.test(s))
        return [editAction('CAPTIONS', whole, 0)];
      return [editAction('REMOVE_CAPTION', range)];
    }
    if (/자막(?:을|이)?(?:다시)?(?:켜|보여|표시|활성화)/.test(s))
      return [editAction('CAPTIONS', whole, 1)];
    const content = raw
      .match(
        /(?:자막|문구|멘트|글씨|텍스트)(?:은|는|으로|을|를|에)?\s+(.+?)(?:(?:으로|로|라고|이라고)\s*(?:바꿔|수정|해|넣|적|써|해줘|변경|하고|설정)|\s+(?:넣어|넣고|추가해|써|달아))/
      )?.[1]
      ?.trim();
    if (
      content &&
      !/^(?:추가|조금|삭제|더|그대로|새로|좀|여기|어울리게|예쁘게|알아서)$/.test(
        content
      )
    )
      return [editAction('CAPTION', range, null, content)];
    if (/넣|추가|바꿔|달아|변경|수정|적어|써/.test(s))
      return [editAction('CAPTION', range)];
    return [];
  }
  if (/(?:목소리|말소리|대사).*(?:묻|안들|잘들|살려|선명|또렷)/.test(s)) {
    const edits: EditAction[] = [];
    if (!ctx.audio.keepOriginal) edits.push(editAction('ORIGINAL', whole, 1));
    const range = inherited ?? scopeFor(s, ctx, true);
    const audible = ctx.audio.clips.some(
      (c) =>
        !c.muted &&
        c.volume > 0 &&
        c.startFrame < range.end &&
        c.startFrame + c.durationFrames > range.start
    );
    if (audible) edits.push(...musicEdit(s + '낮춰', ctx, range));
    if (!edits.length)
      throw Error(
        '현장음이 켜져 있고 이 구간에서 들리는 배경음악은 없어요. 음악 탭에서 원본 소리를 확인해 주세요.'
      );
    return edits;
  }
  if (music.test(s)) {
    if (/교체|새로|생성|작곡|피아노|기타|장르|업로드|다른곡|다른노래/.test(s))
      return [];
    return musicEdit(s, ctx, inherited);
  }
  if (source.test(s) && (turnOff.test(s) || turnOn.test(s))) {
    if (/장면|컷|초|여기|지금|번/.test(s))
      throw Error('현장음은 영상 전체에서만 켜거나 끌 수 있어요.');
    return [editAction('ORIGINAL', whole, turnOn.test(s) ? 1 : 0)];
  }
  if (
    /전환|이어지|연결|넘어가|넘어갈|넘길|장면사이/.test(s) &&
    /부드|자연|페이드|매끄|없애|제거/.test(s)
  ) {
    const cuts = scenes(ctx);
    const current = sceneFor(s, ctx);
    const i = Math.min(current.index, cuts.length - 2);
    if (i < 0) return [];
    const length = frames(s.match(/(\d+(?:\.\d+)?)초/)?.[1] ?? '0.5');
    const duration = /없애|제거/.test(s) ? 0 : length;
    return [
      editAction('FADE_OUT', cuts[i]!, duration),
      editAction('FADE_IN', cuts[i + 1]!, duration)
    ];
  }
  if (
    /페이드인|페이드아웃|서서히|점점|부드럽게|천천히/.test(s) &&
    /밝아|어두|시작|끝|사라|페이드|마무리|나타/.test(s)
  ) {
    const incoming = /페이드인|밝아|시작|나타/.test(s);
    const cut = /컷|장면|씬|번|지금/.test(s)
      ? sceneFor(s, ctx)
      : sceneFor(incoming ? '처음' : '마지막', ctx);
    return [
      editAction(
        incoming ? 'FADE_IN' : 'FADE_OUT',
        cut,
        frames(s.match(/(\d+(?:\.\d+)?)초/)?.[1] ?? '1')
      )
    ];
  }
  if (
    /나눠|나누기|분할|잘라|자르기|쪼개/.test(s) &&
    !/삭제|버려|남겨|제거|부터|까지|잘라내|줄여/.test(s)
  )
    return [editAction('SPLIT', at(pointFor(s, ctx)))];
  if (
    /장면|컷|씬|번째|번/.test(s) &&
    /순서|맨앞|맨뒤|옮겨|앞으로|뒤로|먼저/.test(s)
  ) {
    const cuts = scenes(ctx);
    if (/순서.*(?:바꿔|반대|뒤집|교체)/.test(s) && cuts.length === 2)
      return [editAction('MOVE', cuts[1]!, 1)];
    const target = sceneFor(s, ctx);
    const dest = s.match(/(\d+)(?:번|번째)(?:자리)?(?:로|으로)옮/)?.[1];
    const position = dest
      ? Number(dest)
      : /맨앞|먼저|처음으로/.test(s)
        ? 1
        : /맨뒤|끝으로/.test(s)
          ? cuts.length
          : /앞으로/.test(s)
            ? target.index
            : /뒤로/.test(s)
              ? target.index + 2
              : 0;
    return position ? [editAction('MOVE', target, position)] : [];
  }
  if (
    /초|프레임|칸|컷|장면|씬|번|처음|맨끝|\d+:\d+/.test(s) &&
    /가자|가줘|이동|보여|재생해|넘겨|돌려|되감|앞으로|뒤로|왼쪽|오른쪽|으로$|로$|^(?:다음|이전)(장면|컷)$/.test(
      s
    )
  )
    return [editAction('SEEK', at(pointFor(s, ctx)))];
  return [];
}

export function interpret(input: string, ctx: EditContext): Operation[] {
  if (input.length > 800 || /[\uE000\uE001]/.test(input)) return [];
  const quoted: string[] = [];
  // Separate quoted copy before scanning for actions, punctuation and Korean conjunctions.
  const sourceText = input
    .trim()
    .replace(
      /“([^”]+)”|‘([^’]+)’|「([^」]+)」|"([^"]+)"|'([^']+)'/gu,
      (_, ...groups) =>
        `\uE000${quoted.push(groups.slice(0, 5).find(Boolean)) - 1}\uE001`
    );
  if (/["“”‘’「」']/.test(sourceText)) return [];
  const clauses = sourceText
    .split(
      /[,，;\n]+|[.](?!\d)|(?:그리고|그다음(?:에)?|또한|추가로|거기에)\s*|(?<=(?:넣|하|켜|끄|달|바꾸|낮추|높이|줄이|키우|적|쓰|살리|보이|나누|띄우|해주|달아주|넣어주|없애|지우)고)\s*/
    )
    .map((p) => p.trim())
    .filter(Boolean);
  const actions: Operation[] = [];
  let previous: FrameRange | undefined;
  for (const fragment of clauses) {
    const refs = Array.from(fragment.matchAll(/\uE000(\d+)\uE001/g));
    if (refs.length > 1) return [];
    const text = refs[0] ? quoted[Number(refs[0][1])] : undefined;
    const raw = fragment.replace(/\uE000\d+\uE001/g, '');
    // Resolve references before computing relative volume or choosing an existing cue.
    const inherited = /그\s*(장면|부분|구간|컷)/.test(raw)
      ? previous
      : undefined;
    const local = clause(raw, text, ctx, inherited);
    if (!local.length) return [];
    previous = local.at(-1);
    actions.push(...local);
  }
  const gaps = actions.filter((a) => a.kind === 'CAPTION' && a.text === null);
  if (gaps.length > 1)
    throw Error(
      '자막 문구를 하나씩 알려 주세요. 여러 개라면 문구마다 따옴표를 붙여 주세요.'
    );
  if (gaps[0]) throw new NeedCaption(gaps[0], actions);
  return actions;
}

import {
  editAction,
  type EditAction,
  type FrameRange
} from '#shared/edit-assistant';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import { at, cues, scenes, wholeFor, type EditContext } from './context';
import {
  frames,
  ordinals,
  ordinal,
  sceneWords,
  allScenes,
  sceneFor,
  sceneSpan,
  scopeFor,
  pointFor,
  resolveTitle
} from './scope';
import { musicTargets } from './music';
import { advancedRequest } from './requests';
import { mediaRequest } from './media';
import { timingRequest } from './timing';
import type { Operation } from './operation';
import { recommendations } from './recommendations';

// Match short navigation commands separately. Words inside a caption must never trigger a command.
const controls = {
  apply:
    /^(?:(?:응|네|좋아|그래)?(?:이대로|그대로|전부|모두|다|선택한것만)?(?:적용|반영|확정)(?:시켜|해)?|좋아|오케이)$/,
  cancel: /^(?:취소|됐어|아니|변경취소|제안취소|취소해|그만|없던일로)$/,
  undo: /^(?:한단계|방금(?:한거|것|걸|거)?|마지막변경)?(?:실행취소|되돌려|되돌리기|돌려놔|원래대로|이전으로|undo)$/,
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
  youtube:
    /^(?:(?:이|현재|편집한)?영상을?)?(?:유튜브|youtube)(?:쇼츠|shorts)?(?:에|로)?(?:업로드(?:해|하기)?|올려|올리기)$/,
  export:
    /^(?:완성한|편집한)?(?:영상|파일|mp4|완성본|결과물)?(?:을|를|로)?(?:다운로드|내보내기|내보내|받기|저장|뽑아)(?:해)?$/,
  help: /^(?:도움말|안녕|예시|예제|시작하기|(?:뭐|뭘|어떤편집을?|무슨편집을?|무엇을?)할수있어|어떻게해|사용법|추천|뭐부터할까)(?:보여|알려|해)?$/,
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
  inherited?: FrameRange,
  voiceOnly = false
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
      range = wholeFor(ctx);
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
  const targets = musicTargets(ctx, range, voiceOnly);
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
// Unsupported requests must not be guessed as replacement caption text.
export function editHint(message: string) {
  const s = message.replace(/\s/g, '');
  if (/나머지|그외의/.test(s))
    return '바꿀 구간을 하나씩 지정해 주세요. “3번부터 5번 컷까지 음악을 20%로”처럼 요청할 수 있어요.';
  if (!subtitle.test(s)) return;
  if (
    /번역|영어|영문|한국어|한글|일본어|일어로|중국어|스페인어|프랑스어|외국어/.test(
      s
    )
  )
    return '자막 번역은 한국어, 영어, 일본어, 중국어 중에서 골라 주세요. 예를 들어 “자막 영어로 번역해 줘”라고 할 수 있어요.';
  if (
    /크기|색상|색깔|색(?:으로|을|만)|글꼴|폰트|위치|크게|작게|위로|아래로|굵게|두껍게/.test(
      s
    )
  )
    return '“자막을 노란색 40px로”, “자막을 위쪽에 굵게”처럼 원하는 색이나 크기, 위치를 지정해 주세요.';
  if (
    !allScenes.test(s) &&
    /장면|컷|씬|초|번|여기|지금/.test(s) &&
    /자막(?:을|만|은|이)?(?:다시)?(?:켜|꺼|끄|숨겨)/.test(s)
  )
    return '자막 켜기와 끄기는 영상 전체에 적용돼요. 특정 구간의 문구를 지우려면 “2번 컷 자막 삭제”처럼 요청해 주세요.';
}

function clause(
  raw: string,
  quoted: string | undefined,
  ctx: EditContext,
  inherited?: FrameRange
): Operation[] {
  const whole = wholeFor(ctx);
  const s = raw
    .toLowerCase()
    .replace(/[\s?!。]/g, '')
    .replace(
      /(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)초/g,
      (_, word: string) =>
        String(word === '한' ? 1 : ordinals.indexOf(word) + 1) + '초'
    );
  if (/(?<![\d초번컷씬면])[-−]\d+(?:\.\d+)?(?:초|번|컷|프레임|장면)/.test(s))
    throw Error('음수는 사용할 수 없어요. 장면 번호와 시간을 확인해 주세요.');
  const preserve = s.match(
    /(자막|배경음악|음악)(?:은|는|을|를)?(?:건드리지말고|바꾸지말고|그대로두고)/
  );
  if (preserve) {
    const rest = s.replace(preserve[0], '');
    const keepCaption = preserve[1] === '자막';
    if (
      keepCaption
        ? !music.test(rest) || subtitle.test(rest) || quoted !== undefined
        : music.test(rest) || !subtitle.test(rest)
    )
      return [];
    const edits = clause(rest, quoted, ctx, inherited);
    const allowed = keepCaption
      ? ['VOLUME', 'MUTE', 'MUSIC_IN', 'MUSIC_OUT']
      : ['CAPTION', 'REMOVE_CAPTION'];
    return edits.every((a) => allowed.includes(a.kind)) ? edits : [];
  }
  if (
    /하지마|말고|않게|않아|취소|기존대로|필요없|지말|그만|아니라|아닌|안바|지마/.test(
      s
    )
  )
    return [];
  const advanced = advancedRequest(s, ctx, inherited, quoted);
  if (advanced) return advanced;
  if (editHint(inherited ? '그장면' + s : s)) return [];
  if (quoted === undefined) {
    const swap = s.match(
      /^(\d+|첫|마지막)(?:번째|번)?(?:컷|장면|씬)?(?:과|와|이랑|랑)(\d+|첫|마지막)(?:번째|번)?(?:컷|장면|씬)?(?:의|을|를)?(?:서로)?(?:순서|자리|위치)?(?:를|을)?(?:서로)?(?:맞바꿔|바꿔|교체|교환)(?:해)?(?:줘요?|주세요)?$/
    );
    if (swap && /컷|장면|씬|번/.test(s)) {
      const target = (name: string) =>
        sceneFor(/\d/.test(name) ? name + '번' : name + '장면', ctx);
      const a = target(swap[1]!),
        b = target(swap[2]!);
      const [first, last] = a.index < b.index ? [a, b] : [b, a];
      if (first.index === last.index)
        throw Error('서로 다른 두 장면을 골라 주세요.');
      return [
        {
          kind: 'SWAP',
          start: first.start,
          end: last.end,
          first: first.index,
          last: last.index
        }
      ];
    }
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
  if (quoted === undefined && /이동|보여|가줘|틀어|재생/.test(s)) {
    const title = s.replace(
      /(?:장면|컷)?(?:으로|로|을|를)?(?:이동해?|보여|가|틀어|재생해?)(?:줘요?|주세요)?$/,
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
    const range = inherited ?? scopeFor(s, ctx, false);
    if (quoted !== undefined && /삭제|지워|없애|제거/.test(s)) {
      const found = cues(ctx).filter(
        (c) =>
          c.text === quoted &&
          c.startFrame >= range.start &&
          c.endFrame <= range.end
      );
      if (found.length !== 1)
        throw Error(
          '해당 구간에서 지울 문구를 하나로 특정할 수 없어요. 자막 문구와 시간을 확인해 주세요.'
        );
      const cue = found[0]!;
      return [
        editAction('REMOVE_CAPTION', {
          start: cue.startFrame,
          end: cue.endFrame
        })
      ];
    }
    if (quoted !== undefined)
      return [editAction('CAPTION', range, null, quoted)];
    if (turnOff.test(s) && !/다시|해제/.test(s)) {
      if (!inherited && !/장면|컷|초|번|현재|지금|여기|삭제|지워/.test(s))
        return [editAction('CAPTIONS', whole, 0)];
      return [editAction('REMOVE_CAPTION', range)];
    }
    if (/자막(?:을|이)?(?:다시)?(?:켜|보여|표시|활성화)/.test(s))
      return [editAction('CAPTIONS', whole, 1)];
    if (
      ctx.title &&
      /(?:영상|프로젝트|기획안?|선택한|골랐던|고른|아까|기존)(?:의)?제목/.test(
        s
      ) &&
      /넣|적어|추가|달아|써|붙여|바꿔/.test(s)
    )
      return [editAction('CAPTION', range, null, ctx.title)];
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
      throw Error('현장음이 켜져 있고 이 구간에서 들리는 배경음악은 없어요.');
    return edits;
  }
  if (/(?:내|나)레이션|더빙/.test(s)) {
    if (/배경음|음악|브금|bgm/.test(s))
      throw Error('배경음악과 내레이션은 나눠서 요청해 주세요.');
    if (
      !/음량|볼륨|페이드|음소거|켜|꺼|줄여|낮춰|올려|높여|키워|작게|크게|잘안들|%|퍼센트/.test(
        s
      )
    )
      return [];
    return musicEdit(s, ctx, inherited, true).map((action) => ({
      ...action,
      voiceOnly: true
    }));
  }
  if (music.test(s)) {
    if (/교체|새로|생성|작곡|피아노|기타|장르|업로드|다른곡|다른노래/.test(s))
      return [];
    return musicEdit(s, ctx, inherited);
  }
  if (source.test(s) && (turnOff.test(s) || turnOn.test(s))) {
    if (inherited || /장면|컷|초|여기|지금|번/.test(s))
      throw Error('현장음은 영상 전체에서만 켜거나 끌 수 있어요.');
    return [editAction('ORIGINAL', whole, turnOn.test(s) ? 1 : 0)];
  }
  if (
    /전환|이어지|연결|넘어가|넘어갈|넘길|장면사이/.test(s) &&
    /부드|자연|페이드|매끄|없애|제거|전환(?:을|효과를?)?(?:넣|추가)/.test(s)
  ) {
    const cuts = scenes(ctx);
    const all =
      allScenes.test(s) || /(?:장면|컷|씬)마다|각(?:장면|컷|씬)/.test(s);
    const pair = s.match(
      /(\d+)(?:번)?(?:컷|장면|씬)?(?:과|와|이랑|랑|하고)(\d+)(?:번|컷|장면|씬)/
    );
    const i = pair
      ? sceneFor(pair[1] + '번', ctx).index
      : Math.min(sceneFor(s, ctx).index, cuts.length - 2);
    if (pair && sceneFor(pair[2] + '번', ctx).index !== i + 1)
      throw Error('전환을 넣을 때는 서로 맞닿은 두 장면을 골라 주세요.');
    if (i < 0) return [];
    const length = frames(s.match(/(\d+(?:\.\d+)?)초/)?.[1] ?? '0.5');
    const duration = /없애|제거/.test(s) ? 0 : length;
    const span = sceneSpan(s, ctx);
    const joins = span
      ? cuts.slice(span.first.index, span.last.index)
      : all
        ? cuts.slice(0, -1)
        : [cuts[i]!];
    return joins.flatMap((cut) => [
      editAction('FADE_OUT', cut, duration),
      editAction('FADE_IN', cuts[cut.index + 1]!, duration)
    ]);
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
    !/삭제|버려|남겨|제거|부터|까지|잘라내|줄여|초(?:로|만|짜리|씩)/.test(s)
  ) {
    const point = pointFor(s, ctx);
    if (ordinal.test(s)) {
      const cut = sceneFor(s, ctx);
      if (point < cut.start || point >= cut.end)
        throw Error('지정한 장면 안에서 나눌 시간을 알려 주세요.');
    }
    return [editAction('SPLIT', at(point))];
  }
  if (
    /장면|컷|씬|번째|번/.test(s) &&
    /순서|맨앞|맨뒤|옮겨|앞으로|뒤로|먼저/.test(s)
  ) {
    const cuts = scenes(ctx);
    if (/순서.*(?:바꿔|반대|뒤집|교체)/.test(s) && cuts.length === 2)
      return [editAction('MOVE', cuts[1]!, 1)];
    const target = sceneFor(s, ctx);
    const relative = s.match(
      /(\d+)(?:번째|번)?(?:컷|장면|씬)?(?:의)?(앞|뒤)(?:으로|로|에)/
    );
    if (
      relative &&
      relative.index &&
      ordinal.test(s.slice(0, relative.index))
    ) {
      const anchor = sceneFor(relative[1] + '번', ctx);
      if (anchor.index === target.index)
        throw Error('옮길 장면과 기준 장면을 다르게 골라 주세요.');
      const index = anchor.index - Number(target.index < anchor.index);
      return [
        editAction('MOVE', target, index + (relative[2] === '뒤' ? 2 : 1))
      ];
    }
    const dest = s.match(
      /(\d+)(?:번|번째)(?:컷|장면|씬)?(?:자리)?(?:로|으로)옮/
    )?.[1];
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
    /가자|가줘|이동|보여|재생|틀어|넘겨|돌려|되감|앞으로|뒤로|왼쪽|오른쪽|으로$|로$|^(?:다음|이전)(장면|컷)$/.test(
      s
    )
  )
    return [editAction('SEEK', at(pointFor(s, ctx)))];
  return [];
}

export function interpret(
  input: string,
  ctx: EditContext,
  followUp?: FrameRange
): Operation[] {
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
  const compact = sourceText.replace(/\s/g, '');
  if (
    !quoted.length &&
    /^(?:배경)?음악(?:을|은)?(?:끄고|빼고)현장음만남겨/.test(compact)
  )
    return clause(compact, undefined, ctx);
  const clauses = sourceText
    .replace(
      /^(?:\d+번\s*(?:장면|컷|씬)(?:은|는)?\s*(?:안\s*바꾸고|그대로\s*두고|건드리지\s*말고)\s*)(?=\d+번)/,
      ''
    )
    .replace(
      /(\uE000\d+\uE001)\s+(?=(?:\d+번|첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:번째\s*)?(?:컷|장면|씬))/g,
      '$1 넣고 '
    )
    .split(
      /[,，;\n]+|[.](?!\d)|(?:그리고|그다음(?:에)?|또한|추가로|거기에)\s*|(?<=줘|주세요|줘요)\s+|(?<=(?:넣|하|켜|끄|달|바꾸|낮추|높이|줄이|키우|적|쓰|살리|보이|나누|띄우|해주|달아주|넣어주|없애|지우)고)\s*/
    )
    .map((p) => p.trim())
    .filter(Boolean);
  const actions: Operation[] = [];
  let previous: FrameRange | undefined = followUp;
  let sceneScope: FrameRange | undefined = followUp;
  for (const part of clauses) {
    const fragment = resolveTitle(part, quoted, ctx);
    const refs = Array.from(fragment.matchAll(/\uE000(\d+)\uE001/g));
    if (refs.length > 1) return [];
    const text = refs[0] ? quoted[Number(refs[0][1])] : undefined;
    const raw = fragment.replace(/\uE000\d+\uE001/g, '');
    // Resolve references before computing relative volume or choosing an existing cue.
    const words = raw.replace(/\s/g, '');
    const explicit = ordinal.test(words) || sceneWords.test(words);
    const inherited: FrameRange | undefined = /그(장면|부분|구간|컷)/.test(
      words
    )
      ? previous
      : !explicit && !allScenes.test(words) && !/초|프레임|\d+:\d+/.test(words)
        ? sceneScope
        : undefined;
    const repeatVolume =
      actions.at(-1)?.kind === 'VOLUME' &&
      text === undefined &&
      explicit &&
      !music.test(words) &&
      /\d+(?:%|프로|퍼센트)/.test(words) &&
      !subtitle.test(words);
    const local = clause(
      repeatVolume ? raw + ' 음악' : raw,
      text,
      ctx,
      inherited
    );
    if (!local.length) return [];
    previous = local.at(-1);
    // Carry a named scene through a joined caption and music request. A
    // standalone timestamp or a batch of titles does not name a scene.
    sceneScope =
      local.length === 1 &&
      (explicit || inherited) &&
      !allScenes.test(words) &&
      /^(?:CAPTION|REMOVE_CAPTION|CAPTION_STYLE|VOLUME|MUTE)$/.test(
        local[0]!.kind
      )
        ? previous
        : undefined;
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

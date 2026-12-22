import { editAction, type FrameRange } from '#shared/edit-assistant';
import type { CaptionStyle, PictureLook } from '#shared/studio-timeline';
import { cues, scenes, wholeFor, type EditContext } from './context';
import { frames, ordinal, scopeFor, sceneWords, sceneSpan } from './scope';
import { captionColors, type AdvancedEdit } from './advanced';
import type { Operation } from './operation';

const subtitle = /자막|문구|글씨|글자|캡션|텍스트/;
const every =
  /(?:각|매)(?:컷|장면|씬)|(?:컷|장면|씬)(?:마다|별)|전체|모든|전부/;
const reset =
  /초기화|되돌|원래대로|기본으로|해제|빼줘|지워|없애|끄기|꺼줘|제거/;

function captionStyle(s: string): CaptionStyle {
  const style: CaptionStyle = {};
  const color = s.match(/#[a-f0-9]{6}(?![a-f0-9])/i)?.[0]?.toUpperCase();
  const byName = Object.entries(captionColors).find(([, name]) =>
    s.includes(name)
  )?.[0];
  const found =
    color ??
    byName ??
    (/노랑|노랗|노란|옐로/.test(s)
      ? '#FFDE36'
      : /빨강|붉은|빨갛|레드/.test(s)
        ? '#FF4949'
        : /하얀|하양|흰글|화이트|하얗/.test(s)
          ? '#FFFFFF'
          : /검정|검은|블랙/.test(s)
            ? '#000000'
            : /파랑|파란|블루/.test(s)
              ? '#3680FF'
              : /녹색|그린|초록/.test(s)
                ? '#5EE986'
                : /핑크/.test(s)
                  ? '#FF94D2'
                  : undefined);
  if (found) style.color = found;
  const size = s.match(
    /(?:크기|글꼴|글자|폰트)(?:는|를|을)?(\d{1,3})(?![\d초번])|(\d+)(?:px|픽셀|포인트|pt)/
  );
  if (size) {
    style.size = Number(size[1] ?? size[2]);
    if (style.size < 16 || style.size > 72)
      throw Error('자막 크기는 16~72px로 지정해 주세요.');
  } else if (/크게|키워|크기늘려/.test(s))
    style.size = /더크게|아주|크게크게/.test(s) ? 48 : 40;
  else if (/작게|크기줄여/.test(s)) style.size = 24;
  if (/상단|위로|위쪽|맨위|위에/.test(s)) style.position = 'TOP';
  else if (/가운데|중앙/.test(s)) style.position = 'CENTER';
  else if (/하단|아래|밑으로/.test(s)) style.position = 'BOTTOM';
  if (/명조|세리프|바탕체/.test(s)) style.font = 'SERIF';
  else if (/고딕|산스/.test(s)) style.font = 'SANS';
  else if (/굵게|두껍게|볼드|진하게/.test(s)) style.font = 'BOLD';
  if (/배경|박스/.test(s))
    style.box = !/없|빼|지워|제거|꺼|숨겨|투명|해제/.test(s);
  return style;
}

function lookRequest(s: string, where: FrameRange): AdvancedEdit | undefined {
  const range = { tool: 'editor' as const, kind: 'LOOK' as const, ...where };
  if (/모자이크|블러|얼굴가려|얼굴을가려|얼굴가리/.test(s)) {
    if (reset.test(s))
      return { ...range, title: '모자이크 해제', reset: 'mosaic', look: {} };
    if (
      /차량|번호판|자동차|간판|로고|글씨|특정인|가방|상표|한명|사람만/.test(s)
    )
      throw Error(
        '얼굴 자동 감지 또는 상단·중앙·하단·왼쪽·오른쪽·전체 중 가릴 영역을 지정해 주세요.'
      );
    const mosaic = /얼굴|인물|사람/.test(s)
      ? 'FACES'
      : /위쪽|상단/.test(s)
        ? 'TOP'
        : /아래|하단/.test(s)
          ? 'BOTTOM'
          : /오른쪽|우측/.test(s)
            ? 'RIGHT'
            : /왼쪽|좌측/.test(s)
              ? 'LEFT'
              : /중앙|가운데/.test(s)
                ? 'CENTER'
                : 'FULL';
    return { ...range, look: { mosaic }, title: '모자이크' };
  }
  if (
    /흔들|떨림|안정화|손떨|스태빌/.test(s) &&
    /보정|잡아|안정화|줄여|제거|없애|고쳐|방지|스태빌/.test(s)
  )
    return /초기화|해제|보정(?:을)?(?:꺼|빼|제거)/.test(s)
      ? { ...range, title: '흔들림 보정 해제', reset: 'stabilize', look: {} }
      : { ...range, title: '흔들림 보정', look: { stabilize: true } };
  if (
    !/색보정|색감|색상보정|밝기|밝게|어둡게|채도|명암|대비|흑백|따뜻한|따뜻하게|차갑게|선명하게|화사하게|시네마틱|컬러보정/.test(
      s
    )
  )
    return;
  if (reset.test(s))
    return { ...range, title: '색보정 해제', reset: 'color', look: {} };
  const look: PictureLook = {};
  const amount = (key: string) =>
    s.match(
      new RegExp('(?:' + key + ')(?:을|를|는|은)?([+-]?\\d+)(?:%|로|으로|$)')
    )?.[1];
  const low = /줄여|낮춰|내려|감소/.test(s);
  if (/흑백/.test(s)) look.saturation = 0;
  else if (/채도/.test(s))
    look.saturation = Number(amount('채도') ?? (low ? 82 : 118));
  if (/밝게|어둡게|밝기/.test(s))
    look.brightness = Number(
      amount('밝기') ?? (/어둡게/.test(s) || low ? -8 : 8)
    );
  if (/명암|대비/.test(s))
    look.contrast = Number(amount('명암|대비') ?? (low ? 90 : 112));
  if (/따뜻|차갑/.test(s)) look.warmth = /따뜻/.test(s) ? 18 : -18;
  if (!Object.keys(look).length)
    Object.assign(look, {
      brightness: 2,
      contrast: 106,
      saturation: 110,
      warmth: 3
    });
  if (
    Math.abs(look.brightness ?? 0) > 80 ||
    (look.saturation ?? 0) < 0 ||
    (look.saturation ?? 0) > 200 ||
    (look.contrast ?? 100) < 30 ||
    (look.contrast ?? 100) > 200
  )
    throw Error(
      '밝기는 -80~80, 채도는 0~200%, 대비는 30~200%로 지정해 주세요.'
    );
  return { ...range, title: '색보정', look };
}

export function advancedRequest(
  s: string,
  ctx: EditContext,
  inherited?: FrameRange,
  quoted?: string
): Operation[] | undefined {
  const whole = wholeFor(ctx);
  const scope = () =>
    inherited ??
    (every.test(s) && !sceneSpan(s, ctx) && !/\d초/.test(s)
      ? whole
      : scopeFor(s, ctx, true));
  if (subtitle.test(s)) {
    if (
      /번역|영어|한국어|일본어|중국어|스페인어|프랑스어|더빙|레이션|음성/.test(
        s
      )
    )
      return;
    const style = captionStyle(s);
    const clear = reset.test(s) && /스타일|서식|색상|글꼴|폰트/.test(s);
    if (!clear && !Object.keys(style).length) return;
    const range = scope();
    const edits: Operation[] = [];
    if (quoted !== undefined)
      edits.push(
        editAction(
          'CAPTION',
          inherited ?? scopeFor(s, ctx, false),
          null,
          quoted
        )
      );
    if (!cues(ctx).length && !edits.length && !clear) {
      for (const scene of scenes(ctx)) {
        const start = Math.max(scene.start, range.start),
          end = Math.min(scene.end, range.end);
        if (start < end && scene.title.trim())
          edits.push(editAction('CAPTION', { start, end }, null, scene.title));
      }
    }
    edits.push({
      tool: 'editor',
      kind: 'CAPTION_STYLE',
      ...range,
      style,
      reset: clear
    });
    return edits;
  }
  if (quoted !== undefined) return;
  if (
    /^(?:영상(?:의)?|전체|모든)?(?:오디오|소리|사운드)(?:를|을|는|은)?(?:전부|모두|다|전체)(?:빼|꺼|없애|제거|지워|음소거)/.test(
      s
    ) ||
    /^(?:배경)?음악(?:을|은)?(?:끄고|빼고)현장음만남겨/.test(s) ||
    s.startsWith('현장음만남겨')
  )
    return [
      {
        tool: 'editor',
        kind: 'MIX',
        ...whole,
        keepOriginal: s.includes('현장음')
      }
    ];
  if (
    /음원|노래|사운드|음악|현장음|오디오|목소리|레이션|사진|이미지|마커|책갈피|전환|배경음|오버레이|페이드|경계|업로드|대본/.test(
      s
    )
  )
    return;
  if (
    !/^(?:\d+:)+\d+$/.test(s) &&
    /가로로|세로로|가로영상|세로영상|가로형|세로형|정사각|16[:대]9|9[:대]16|1[:대]1/.test(
      s
    ) &&
    !/회전|돌려/.test(s)
  ) {
    if (ordinal.test(s) || inherited || /장면|컷/.test(s))
      throw Error(
        '화면 비율은 영상 전체에 적용돼요. “영상 가로로 바꿔 줘”처럼 요청해 주세요.'
      );
    return [
      {
        tool: 'editor',
        kind: 'CANVAS',
        ...whole,
        canvas: /가로|16[:대]9/.test(s)
          ? 'LANDSCAPE'
          : /정사각|1[:대]1/.test(s)
            ? 'SQUARE'
            : 'PORTRAIT'
      }
    ];
  }
  if (
    /모자이크|블러|얼굴|흔들|떨림|안정화|스태빌|색|밝|어둡|채도|명암|대비|흑백|따뜻|차갑|선명|화사|시네마틱|컬러/.test(
      s
    )
  ) {
    const result = lookRequest(s, scope());
    if (result) return [result];
  }
  const speed = s.match(/(-?\d+(?:\.\d+)?)(?:배(?:속)?|x)(?![경치])/);
  if (speed || /슬로우?모션|정배속|원래속도|느리게|빠르게/.test(s)) {
    if (!speed && /넘어|전환|재생해|이동|가줘/.test(s)) return;
    const rate = speed
      ? Number(speed[1])
      : /정배속|원래속도/.test(s)
        ? 1
        : /빠르게/.test(s)
          ? 1.5
          : 0.5;
    return [{ tool: 'editor', kind: 'RETIME', ...scope(), rate }];
  }
  const explicit = ordinal.test(s) || sceneWords.test(s) || inherited;
  if (
    !/삭제|지워|제거|잘라|자르기|컷팅|덜어|단축|줄여|줄이|늘려|길이|빼줘|없애|초로(?:바꿔|해|맞춰|변경)/.test(
      s
    )
  )
    return;
  if (/나눠|분할|마커|보정|편집점|파일|효과|시간표시|소리/.test(s)) return;
  const target = s.match(/(\d+(?:\.\d+)?)초(?:로|짜리|길이)/);
  const by = s.match(
    /(\d+(?:\.\d+)?)초(?:만큼|만|를|을)?(줄여|줄이|늘려|단축)/
  );
  if (target || by) {
    const range = scope();
    const length = range.end - range.start;
    const desired = target
      ? frames(target[1]!)
      : length + (by![2] === '늘려' ? 1 : -1) * frames(by![1]!);
    if (desired <= 0)
      throw Error(
        '한 프레임 이상 남겨 주세요. 컷 전체를 지우려면 “3번 컷 삭제”처럼 요청해 주세요.'
      );
    if (desired < length && !/배속|속도/.test(s))
      return [
        {
          tool: 'editor',
          kind: 'REMOVE_RANGE',
          start: range.start + desired,
          end: range.end
        }
      ];
    if (desired > length && /잘라|자르기|줄여/.test(s))
      throw Error('원래 구간보다 길어요. 더 짧은 시간을 지정해 주세요.');
    return [{ tool: 'editor', kind: 'RETIME', ...range, frames: desired }];
  }
  const interval =
    /\d초?(?:부터|에서|~|–|-)\d+(?:\.\d+)?초|(?:첫|마지막|끝|앞|뒤|초반|처음)\d+(?:\.\d+)?초|\d초(?:부터|까지)/.test(
      s
    );
  if (!interval && /\d초/.test(s)) return;
  if (interval || (explicit && /삭제|제거|잘라내|지워|없애|빼줘/.test(s)))
    return [{ tool: 'editor', kind: 'REMOVE_RANGE', ...scope() }];
}

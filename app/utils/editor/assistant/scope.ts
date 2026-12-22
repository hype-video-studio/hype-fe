import type { FrameRange } from '#shared/edit-assistant';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import { cues, scenes, wholeFor, type EditContext } from './context';

export const frames = (number: string) => Math.round(Number(number) * fps);
export const ordinals = [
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
export const ordinal =
  /(첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열)(?:번째|번|째)|첫(?=장면|컷|부분|씬|자막)|(\d+)(?:번째|번(?!째)|(?=컷|장면|씬))|(?:컷|장면|씬)(\d+)(?![\d.초%]|프레임|퍼센트|프로)/;
export const allScenes = /전체|모든|전부|영상내내|처음부터끝/;
export const sceneWords =
  /장면|컷|씬|여기|지금|현재|마지막|엔딩|후반|전반|오프닝|도입/;
const numberedRange =
  /(\d+|처음|첫)(?:(?:번째|번)?(?:컷|장면|씬)|번)?(?:~|부터|에서|–|-)(?:(\d+)(?:번째|번|컷|장면|씬)|(마지막|끝)(?:장면|컷|씬)?까지)/;

export function sceneFor(s: string, ctx: EditContext) {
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

export function sceneSpan(s: string, ctx: EditContext) {
  const span = s.match(numberedRange);
  if (!span || (!span[2] && !/\d|컷|장면|씬/.test(span[0]))) return;
  const first = sceneFor(
    /첫|처음/.test(span[1]!) ? '처음' : span[1] + '번',
    ctx
  );
  const last = sceneFor(span[2] ? span[2] + '번' : '마지막', ctx);
  if (last.index < first.index)
    throw Error('시작 장면보다 뒤에 있는 끝 장면을 골라 주세요.');
  return { first, last };
}

export function scopeFor(
  s: string,
  ctx: EditContext,
  defaultAll: boolean
): FrameRange {
  const whole = wholeFor(ctx);
  const span = sceneSpan(s, ctx);
  if (span) return { start: span.first.start, end: span.last.end };
  if (
    /\d+(?:번째|번)?(?:컷|장면|씬)?(?:과|와|이랑|랑|및|하고|·)\d+(?:번|컷|장면|씬)/.test(
      s
    )
  )
    throw Error(
      '장면마다 따로 요청하거나 “3번부터 5번 컷까지”처럼 구간을 알려 주세요.'
    );
  const scoped = ordinal.test(s) || /장면|컷|씬/.test(s);
  const selected = scoped && !allScenes.test(s) ? sceneFor(s, ctx) : undefined;
  function within(range: FrameRange) {
    if (selected && (range.start < selected.start || range.end > selected.end))
      throw Error(
        '지정한 장면의 길이를 벗어나요. 장면 안에서 시작과 끝 시간을 골라 주세요.'
      );
    if (range.start < 0 || range.end > whole.end || range.start >= range.end)
      throw Error('영상 안에서 시작과 끝 시간을 확인해 주세요.');
    return range;
  }
  const duration = s.match(
    /(\d+(?:\.\d+)?)초(?:에서|부터|에)(\d+(?:\.\d+)?)초(?:간|동안)/
  );
  if (duration) {
    const start = frames(duration[1]!);
    return within({ start, end: start + frames(duration[2]!) });
  }
  const between = s.match(
    /(\d+(?:\.\d+)?)초?(?:부터|에서|~|–|-)(\d+(?:\.\d+)?)초/
  );
  if (between)
    return within({ start: frames(between[1]!), end: frames(between[2]!) });
  const edge = s.match(/(첫|마지막|끝|앞|뒤|초반|처음)(\d+(?:\.\d+)?)초/);
  if (edge) {
    const length = frames(edge[2]!);
    const { start, end } = selected ?? whole;
    return within(
      /마지막|뒤|끝/.test(edge[1]!)
        ? { start: end - length, end }
        : { start, end: start + length }
    );
  }
  const from = s.match(/(\d+(?:\.\d+)?)초(부터|까지|동안|간|에서|에)/);
  if (from) {
    const n = frames(from[1]!);
    if (from[2] === '까지')
      return within({ start: selected?.start ?? 0, end: n });
    if (from[2] === '동안' || from[2] === '간') {
      const start = selected?.start ?? ctx.frame;
      return within({ start, end: start + n });
    }
    return within({
      start: n,
      end:
        from[2] === '부터'
          ? (selected?.end ?? whole.end)
          : (scenes(ctx).find((c) => n < c.end)?.end ?? whole.end)
    });
  }
  if (allScenes.test(s)) return whole;
  if (selected) return selected;
  if (sceneWords.test(s)) return sceneFor(s, ctx);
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

export function pointFor(s: string, ctx: EditContext) {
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
  if (/맨끝|끝으로/.test(s)) return wholeFor(ctx).end - 1;
  return /컷|장면|씬|번|처음|마지막|시작|엔딩/.test(s)
    ? sceneFor(s, ctx).start
    : ctx.frame;
}

// A title before “장면” identifies a clip. Other quoted strings are literal
// copy, including words that would otherwise be parsed as editing commands.
export function resolveTitle(
  fragment: string,
  quoted: string[],
  ctx: EditContext
) {
  const match = fragment.match(/^(.+?)\s*(?:장면|컷|씬)/);
  if (!match) return fragment;
  const prefix = match[1]!.trim();
  const ref = prefix.match(/^\uE000(\d+)\uE001$/);
  const title = ref ? quoted[Number(ref[1])]! : prefix;
  const compact = (v: string) => v.replace(/\s/g, '').toLowerCase();
  if (!ref && ordinal.test(compact(title))) return fragment;
  const matches = scenes(ctx).filter(
    (c) => compact(c.title) === compact(title)
  );
  if (matches.length > 1)
    throw Error('같은 제목의 장면이 여러 개예요. 장면 번호로 알려 주세요.');
  if (matches[0])
    return matches[0].index + 1 + '번 컷' + fragment.slice(match[0].length);
  const qualifier =
    /[\d\uE000]|장면|컷|씬|모든|전체|마지막|처음|지금|앞|뒤|이전|다음|각|^(이|그)$|현재|첫|둘째|오프닝|엔딩|시작|후반|전반|도입|끝|여기/.test(
      compact(prefix)
    );
  if (ref || (!qualifier && /\s(?:장면|컷|씬)/.test(match[0])))
    throw Error('해당 제목의 장면을 찾을 수 없어요. 장면 번호로 알려 주세요.');
  return fragment;
}

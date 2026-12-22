import { editHint, interpret } from './language';
import type { EditContext } from './context';
import type { Operation } from './operation';

// Explain the limit only after interpretation fails, so a supported command
// or a quoted caption can still use the same words.
export function editFallback(message: string) {
  const s = message.replace(/\s/g, '');
  const hint = editHint(s);
  if (hint) return hint;
  if (/배속|재생속도|슬로모션|슬로우모션/.test(s))
    return '“2번 컷을 1.5배속으로”처럼 0.25배에서 4배 사이로 요청해 주세요.';
  if (/흔들|안정화|모자이크|색보정|가로로|화면비/.test(s))
    return '“첫 장면 흔들림 보정”, “얼굴 모자이크”, “영상 색보정”, “가로로 바꿔 줘”처럼 요청해 주세요.';
  if (/(?:나|내)레이션|더빙/.test(s))
    return '“내레이션 자동으로 만들어 줘”로 자막이나 장면 제목을 읽는 음성을 생성할 수 있어요.';
  if (/자막/.test(s) && /음성|대사|싱크/.test(s))
    return '음성에 자동으로 맞출 수 없어요. “자막 설정 열어 줘”로 시간을 확인한 뒤 “이 자막을 0.5초 앞당겨 줘”처럼 조절해 주세요.';
  if (
    !/자막|음악|사진|마커/.test(s) &&
    /장면|컷|초/.test(s) &&
    /삭제|잘라|줄여|제거/.test(s)
  )
    return '“3번 컷 삭제”, “3초부터 5초까지 잘라 줘”, “첫 장면을 1초 줄여 줘”처럼 알려 주세요.';
  return '어디를 어떻게 바꿀지 조금 더 알려 주세요. “마지막 장면 음악을 줄여 줘”처럼 말해 보세요.';
}

// Match only a complete approval sentence. Captions containing these words are ordinary text.
export function subsetFor(request: string) {
  const match = request
    .replace(/[\s.!?~]/g, '')
    .match(
      /^(자막|문구|음악|배경음악|현장음|사진|동영상|화면|전환)(?:은|을|는|를)?(만|만골라서|빼고|제외하고)(?:적용|반영|확정)(?:해)?(?:줘요?|주세요|줄래요?)?$/
    );
  if (!match) return;
  const keep = match[2]!.startsWith('만');
  const category = match[1]!;
  return (action: Operation) => {
    const kind = action.kind;
    const selected = /자막|문구/.test(category)
      ? kind.includes('CAPTION')
      : /음악/.test(category)
        ? ['SONG', 'VOLUME', 'MUTE', 'MUSIC_IN', 'MUSIC_OUT'].includes(kind)
        : category === '현장음'
          ? kind === 'ORIGINAL'
          : /사진|동영상/.test(category)
            ? kind === 'VISUAL'
            : kind === 'FADE_IN' || kind === 'FADE_OUT' || kind === 'ROLL';
    return selected === keep;
  };
}

export function revise(
  message: string,
  base: EditContext,
  previous: Operation[]
) {
  const volumes = previous.filter((a) => a.kind === 'VOLUME');
  const short = message.replace(/\s/g, '').replace(/^아니[,，]?/, '');
  if (
    volumes.length &&
    /^(?:(?:음악|배경음악)(?:은|을)?)?(?:(?:조금|좀|살짝)?더(?:작게|크게|낮춰|줄여|키워)|\d+%)(?:로|만|해|줘|요|해줘)*$/.test(
      short
    )
  ) {
    const amount = short.match(/(\d+)%/);
    return previous.map((a) => {
      if (a.kind !== 'VOLUME') return a;
      const value = amount
        ? Number(amount[1])
        : Math.max(
            0,
            Math.min(100, a.value! + (/크게|키워/.test(short) ? 5 : -5))
          );
      return { ...a, value };
    });
  }
  const append =
    /^(?:그리고|추가로|거기에|또\s|이어서|(?:자막|배경음악|음악|현장음|사진)도)/.test(
      message
    );
  const anchor = previous[0];
  const sameRange =
    anchor &&
    previous.every((a) => a.start === anchor.start && a.end === anchor.end);
  const actions = interpret(
    message,
    base,
    append && sameRange && /^(?:자막|배경음악|음악)도/.test(message)
      ? anchor
      : undefined
  );
  if (!actions.length || !previous.length) return actions;
  if (append) return [...previous, ...actions];
  const captions = previous.filter((a) => a.kind === 'CAPTION');
  const next = actions[0];
  if (
    captions.length === 1 &&
    actions.length === 1 &&
    next?.kind === 'CAPTION' &&
    /^(?:자막|문구|글자|멘트)?(?:은|는|을|를|만)?[“"'‘「]/.test(short)
  ) {
    return previous.map((a) =>
      a === captions[0] ? { ...a, text: next.text } : a
    );
  }
  return actions;
}

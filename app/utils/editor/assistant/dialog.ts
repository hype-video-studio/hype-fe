import { interpret } from './language';
import type { EditContext } from './context';
import type { Operation } from './operation';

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
  const actions = interpret(message, base);
  if (!actions.length || !previous.length) return actions;
  if (
    /^(?:그리고|추가로|거기에|또\s|이어서|(?:자막|배경음악|음악|현장음|사진)도)/.test(
      message
    )
  )
    return [...previous, ...actions];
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

import type { Script, ScriptCut, ScriptDraft } from './studio';

export type StoryboardDraft = ScriptDraft | { kind: 'order'; order: number[] };

function textFields(cut: ScriptCut) {
  const { title, place, scene, motion, lyric, continuePrevious } = cut;
  return { title, place, scene, motion, lyric, continuePrevious };
}

export function scriptChanged(script: Script, draft: ScriptDraft) {
  if (draft.kind === 'details')
    return (
      draft.values.title !== script.title ||
      draft.values.musicStyle !== script.musicStyle
    );
  const saved = script.cuts.find(
    (cut) => cut.startSecond === draft.values.startSecond
  );
  if (!saved) return false;
  const fields = textFields(draft.values);
  return (Object.keys(fields) as (keyof typeof fields)[]).some(
    (key) => fields[key] !== saved[key]
  );
}

// Keep only the editable values. Photos, attribution and timings belong to the server.
export function serializeStoryboard(
  script: Script,
  revision: string,
  draft: StoryboardDraft | null
) {
  if (!draft) return null;
  if (draft.kind === 'order')
    return JSON.stringify({ revision, kind: 'order', order: draft.order });
  if (draft.revision !== revision || !scriptChanged(script, draft)) return null;
  return JSON.stringify({
    revision,
    kind: draft.kind,
    values:
      draft.kind === 'cut'
        ? { startSecond: draft.values.startSecond, ...textFields(draft.values) }
        : { title: draft.values.title, musicStyle: draft.values.musicStyle }
  });
}

export function restoreStoryboard(
  script: Script,
  revision: string,
  raw: string
): StoryboardDraft | null {
  const saved = JSON.parse(raw);
  if (saved?.revision !== revision) return null;
  const { kind, order, values } = saved;
  if (kind === 'order') {
    if (
      !Array.isArray(order) ||
      order.length !== script.cuts.length ||
      new Set(order).size !== order.length ||
      !order.every((i) => Number.isInteger(i) && i >= 0 && i < order.length) ||
      order.every((i, slot) => i === slot)
    )
      return null;
    return { kind, order };
  }
  if (typeof values?.title !== 'string') return null;
  if (
    kind === 'details' &&
    (values.musicStyle === null || typeof values.musicStyle === 'string')
  )
    return {
      kind,
      revision,
      values: { title: values.title, musicStyle: values.musicStyle }
    };
  if (
    kind !== 'cut' ||
    typeof values.place !== 'string' ||
    typeof values.scene !== 'string' ||
    typeof values.motion !== 'string' ||
    (values.lyric !== null && typeof values.lyric !== 'string') ||
    typeof values.continuePrevious !== 'boolean'
  )
    return null;
  const cut = script.cuts.find((cut) => cut.startSecond === values.startSecond);
  return cut
    ? { kind, revision, values: { ...cut, ...textFields(values) } }
    : null;
}

export function storyboardPositions(cuts: ScriptCut[], order: number[]) {
  let position = 0;
  return order.map((index) => {
    const cut = cuts[index];
    const start = position;
    position += cut.endSecond - cut.startSecond;
    return { index, start, offset: cut.startSecond - start };
  });
}

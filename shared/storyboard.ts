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
    original:
      draft.kind === 'cut'
        ? textFields(
            script.cuts.find((c) => c.startSecond === draft.values.startSecond)!
          )
        : { title: script.title, musicStyle: script.musicStyle },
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

export type ScriptConflict = { field: string; mine: string; latest: string };
const names: Record<string, string> = {
  title: '제목',
  place: '장소',
  scene: '장면 설명',
  motion: '연출',
  lyric: '가사',
  continuePrevious: '장면 연결',
  musicStyle: '음악 스타일'
};
function describe(value: unknown) {
  return typeof value === 'boolean'
    ? value
      ? '연결'
      : '분리'
    : String(value ?? '없음');
}

// Merge only fields changed in this tab. A changed location or a moved cut
// requires an explicit choice instead of copying text onto an unrelated scene.
export function recoverScript(script: Script, revision: string, raw: string) {
  const item = JSON.parse(raw);
  if (!item?.original || item.revision === revision || item.kind === 'order')
    return null;
  const draft = restoreStoryboard(
    script,
    revision,
    JSON.stringify({ ...item, revision })
  );
  if (!draft || draft.kind === 'order') return null;
  const original = item.original;
  const conflicts: ScriptConflict[] = [];
  const cut =
    draft.kind === 'cut'
      ? script.cuts.find((c) => c.startSecond === draft.values.startSecond)
      : null;
  const remote = cut
    ? textFields(cut)
    : { title: script.title, musicStyle: script.musicStyle };
  const fields = draft.kind === 'cut' ? textFields(draft.values) : draft.values;
  const changes: Record<string, unknown> = {};
  for (const [key, mine] of Object.entries(fields)) {
    if (mine === original[key]) continue;
    const latest = Reflect.get(remote, key);
    if (mine === latest) continue;
    changes[key] = mine;
    if (
      original[key] !== latest ||
      (cut && (original.place !== cut.place || original.title !== cut.title))
    ) {
      conflicts.push({
        field: names[key],
        mine: describe(mine),
        latest: describe(latest)
      });
    }
  }
  if (!Object.keys(changes).length) return null;
  const merged: ScriptDraft =
    draft.kind === 'cut'
      ? { kind: 'cut', revision, values: { ...cut!, ...changes } }
      : {
          kind: 'details',
          revision,
          values: {
            title: script.title,
            musicStyle: script.musicStyle,
            ...changes
          }
        };
  return { draft: merged, conflicts };
}

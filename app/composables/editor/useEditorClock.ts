import { computed, inject, provide, type InjectionKey } from 'vue';
import { EDITOR_FPS, TOTAL_FRAMES } from '#shared/studio-audio';
import type { PictureArrangement } from '#shared/studio-timeline';

function editorClock(draft: () => PictureArrangement | null | undefined) {
  const frames = computed(() => draft()?.durationFrames ?? TOTAL_FRAMES);
  const seconds = computed(() => frames.value / EDITOR_FPS);
  const canvas = computed(() => draft()?.canvas ?? 'PORTRAIT');
  return { frames, seconds, canvas };
}
const key: InjectionKey<ReturnType<typeof editorClock>> = Symbol('editorClock');
export function provideEditorClock(draft: () => PictureArrangement | null) {
  const clock = editorClock(draft);
  provide(key, clock);
  return clock;
}
export function useEditorClock() {
  return inject(key, () => editorClock(() => null), true);
}

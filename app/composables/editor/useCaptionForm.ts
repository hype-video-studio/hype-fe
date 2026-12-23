import { computed, onMounted, ref, watch } from 'vue';
import { type CaptionCue } from '#shared/studio-timeline';
import {
  readForm,
  replaceCue,
  sameCue,
  type CaptionForm
} from '~/utils/editor/captionForm';

export function useCaptionForm(
  endpoint: () => string | null,
  cues: () => CaptionCue[],
  frames: () => number | undefined = () => undefined
) {
  const form = ref<CaptionForm | null>(null);
  const error = ref('');
  const key = () => (endpoint() ? 'hype-caption-input:' + endpoint() : null);
  onMounted(() => {
    watch(
      key,
      (name, _, cleanup) => {
        form.value = null;
        error.value = '';
        if (!name) return;
        try {
          form.value = readForm(sessionStorage.getItem(name));
        } catch {}
        cleanup(
          watch(
            form,
            (value) => {
              error.value = '';
              try {
                if (value) sessionStorage.setItem(name, JSON.stringify(value));
                else sessionStorage.removeItem(name);
              } catch {}
            },
            { deep: true, flush: 'sync' }
          )
        );
      },
      { immediate: true, flush: 'sync' }
    );
  });
  const changed = computed(() => {
    const f = form.value;
    if (!f) return false;
    try {
      const track = replaceCue(cues(), f, frames());
      return (
        track.length !== cues().length ||
        track.some((cue, i) => !sameCue(cue, cues()[i]))
      );
    } catch {
      return true;
    }
  });
  const preview = computed(() => {
    try {
      return form.value ? replaceCue(cues(), form.value, frames()) : cues();
    } catch {
      return cues();
    }
  });
  function flush(update: (track: CaptionCue[]) => void) {
    if (!form.value) return true;
    try {
      if (changed.value) update(replaceCue(cues(), form.value, frames()));
      form.value = null;
      return true;
    } catch (e) {
      error.value = (e as Error).message;
      return false;
    }
  }
  return { form, changed, preview, error, flush };
}

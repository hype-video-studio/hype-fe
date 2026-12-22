import { nextTick, onBeforeUnmount, shallowRef, watch } from 'vue';
import { liftProduction } from '~/utils/editor/productionTransition';

const paint = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

// Planning and production stay mounted. Only their shared conversation changes parent.
export function useConversationDock(editing: () => boolean) {
  const conversation = shallowRef<HTMLElement>();
  const destination = shallowRef<HTMLElement>();
  const sourceTime = shallowRef<number>();
  const flying = shallowRef(false);
  let motion: ReturnType<typeof liftProduction>;
  let sequence = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  function clear() {
    clearTimeout(timeout);
    if (motion) window.removeEventListener('resize', clear);
    motion?.dispose();
    motion = undefined;
    flying.value = false;
  }

  watch(
    editing,
    (open) => {
      ++sequence;
      clear();
      sourceTime.value = undefined;
      destination.value = undefined;
      const thread = conversation.value;
      const main = thread?.closest('main');
      if (!thread || !main) return;
      if (!open) {
        void nextTick(() => {
          if (!editing()) main.scrollTop = main.scrollHeight;
        });
        return;
      }
      thread
        .querySelectorAll<HTMLMediaElement>('video, audio')
        .forEach((media) => media.pause());
      const film = thread.querySelector<HTMLVideoElement>('[data-final-video]');
      sourceTime.value = film && !film.ended ? film.currentTime : 0;
      if (
        matchMedia('(prefers-reduced-motion: reduce)').matches ||
        !thread.animate
      )
        return;
      motion = liftProduction(thread, main, film);
      if (!motion) return;
      flying.value = true;
      window.addEventListener('resize', clear, { once: true });
      // Never strand the overlay if the lazy editor fails to mount.
      timeout = setTimeout(clear, 2200);
    },
    { flush: 'sync' }
  );

  async function attach(target: HTMLElement) {
    const token = ++sequence;
    if (!conversation.value || !editing()) return;
    const workspace = target.closest<HTMLElement>('[data-edit-workspace]');
    const active = () => token === sequence && target.isConnected;
    let anchor: number | undefined;
    if (motion && workspace) {
      await paint();
      await paint();
      if (!active()) return;
      try {
        anchor = await motion?.play(workspace);
      } catch {
        // Cancelled animations still converge on the normal editor layout.
        if (active()) clear();
      }
    }
    if (!active()) return;
    destination.value = target;
    flying.value = false;
    await nextTick();
    if (!active()) return;
    const log = target.closest<HTMLElement>('[data-edit-log]');
    if (log) log.scrollTop = log.scrollHeight;
    if (motion) {
      clearTimeout(timeout);
      timeout = setTimeout(clear, 560);
      if (anchor != null) motion.reveal(target, anchor);
    }
    if (
      sourceTime.value !== undefined &&
      !workspace?.hasAttribute('data-mobile-tool')
    )
      workspace
        ?.querySelector<HTMLElement>('[data-edit-chat] textarea')
        ?.focus({ preventScroll: true });
  }

  onBeforeUnmount(() => {
    ++sequence;
    clear();
  });
  return { conversation, destination, sourceTime, flying, attach };
}

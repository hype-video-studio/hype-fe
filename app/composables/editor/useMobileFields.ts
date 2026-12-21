import { onMounted, onBeforeUnmount } from 'vue';

// Keep the focused editor field between the app header and sticky form actions.
// visualViewport also shrinks on mobile keyboards that leave the layout viewport unchanged.
export function useMobileFields() {
  let frame = 0;
  function position() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const field = document.activeElement;
      if (!(
        field instanceof HTMLInputElement ||
        field instanceof HTMLTextAreaElement ||
        field instanceof HTMLSelectElement
      ))
        return;
      if (
        field instanceof HTMLInputElement &&
        ['file', 'range', 'radio', 'checkbox'].includes(field.type)
      )
        return;
      const pane = field.closest<HTMLElement>('[data-mobile-tool] [data-pane]');
      if (!pane) return;
      const rect = field.getBoundingClientRect();
      const view = window.visualViewport;
      const available = view ? view.height + view.offsetTop : innerHeight;
      const bounds = pane.getBoundingClientRect();
      const actions = pane.querySelector<HTMLElement>(
        '[data-script-actions], [data-caption-actions]'
      );
      const top = Math.max(bounds.top, view?.offsetTop ?? 0) + 6;
      const bottom =
        Math.min(
          bounds.bottom,
          available,
          actions?.getBoundingClientRect().top ?? available
        ) - 8;
      if (rect.bottom > bottom || rect.top < top)
        field.scrollIntoView({
          block: 'center',
          inline: 'nearest',
          behavior: 'instant'
        });
    });
  }
  onMounted(() => {
    window.visualViewport?.addEventListener('resize', position);
    window.addEventListener('resize', position);
    document.addEventListener('focusin', position);
  });
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    window.visualViewport?.removeEventListener('resize', position);
    window.removeEventListener('resize', position);
    document.removeEventListener('focusin', position);
  });
}

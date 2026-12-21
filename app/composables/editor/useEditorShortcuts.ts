import { onBeforeUnmount, onMounted } from 'vue';

type Commands = {
  save: (form: HTMLFormElement | null) => void;
  play: () => void;
  move: (frames: number) => void;
  jump: (end: boolean) => void;
  history: (redo: boolean) => void;
};

export function useEditorShortcuts(fps: number, commands: Commands) {
  function handle(event: KeyboardEvent) {
    const target = event.target;
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.keyCode === 229 ||
      event.altKey ||
      !(target instanceof HTMLElement) ||
      (target !== document.body && !target.closest('[data-edit-workspace]')) ||
      document.querySelector('dialog[open], [aria-modal="true"], :popover-open')
    )
      return;
    const key = event.key.toLowerCase();
    const modified = event.ctrlKey || event.metaKey;
    if (modified && !event.shiftKey && (key === 's' || event.code === 'KeyS')) {
      event.preventDefault();
      if (!event.repeat)
        commands.save(target.closest('form[data-timeline-edit]'));
      return;
    }
    if (
      target.isContentEditable ||
      target.closest(
        'input,textarea,select,summary,audio,video[controls],[role="separator"],[role="textbox"],[role="slider"]'
      )
    )
      return;
    if (modified) {
      if (
        key === 'z' ||
        key === 'y' ||
        event.code === 'KeyZ' ||
        event.code === 'KeyY'
      ) {
        event.preventDefault();
        commands.history(
          event.shiftKey || key === 'y' || event.code === 'KeyY'
        );
      }
      return;
    }
    if (key === 'arrowleft' || key === 'arrowright') {
      event.preventDefault();
      commands.move(
        (key === 'arrowleft' ? -1 : 1) * (event.shiftKey ? fps : 1)
      );
    } else if (!event.shiftKey && (key === 'home' || key === 'end')) {
      event.preventDefault();
      commands.jump(key === 'end');
    } else if (
      !event.shiftKey &&
      (key === 'k' ||
        event.code === 'KeyK' ||
        (key === ' ' && !target.closest('button,a,[role="button"]')))
    ) {
      event.preventDefault();
      if (!event.repeat) commands.play();
    }
  }
  onMounted(() => window.addEventListener('keydown', handle));
  onBeforeUnmount(() => window.removeEventListener('keydown', handle));
}

import { shallowRef, onMounted, onBeforeUnmount } from 'vue';
const desktopColumns = [
  { defaultSize: '19%', minSize: 110 },
  { defaultSize: '34%', minSize: 90 },
  { defaultSize: '47%', minSize: 280 }
];
export const conversationColumns = [
  { defaultSize: '22%', minSize: 215 },
  { defaultSize: '49%', minSize: 300 },
  { defaultSize: '29%', minSize: 320 }
];
export const focusedColumns = [
  { defaultSize: '26%', minSize: 215 },
  { defaultSize: '74%', minSize: 300 }
];
export const conversationRows = [
  { defaultSize: '68%', minSize: 300 },
  { defaultSize: '32%', minSize: 216 }
];
const mobileColumns = [
  { defaultSize: '40%', minSize: 100 },
  { defaultSize: '60%', minSize: 90 }
];
const desktopRows = [
  { defaultSize: '70%', minSize: 260 },
  { defaultSize: '30%', minSize: 170 }
];
const handle =
  'relative grid place-items-center hover:before:bg-(--edit-accent) focus-visible:before:bg-(--edit-accent) active:before:bg-(--edit-accent)';
const columnHandle = handle + ' w-2 before:h-full before:w-px';
const rowHandle = handle + ' h-2 before:h-px before:w-full';

export function useEditorLayout(query: string) {
  const desktop = shallowRef(true);
  onMounted(() => {
    const media = window.matchMedia(query);
    const update = () => {
      desktop.value = media.matches;
    };
    update();
    media.addEventListener('change', update);
    onBeforeUnmount(() => media.removeEventListener('change', update));
  });
  return {
    desktop,
    desktopColumns,
    mobileColumns,
    desktopRows,
    columnHandle,
    rowHandle
  };
}

<template>
  <div
    aria-hidden="true"
    data-composition-guide
    class="pointer-events-none absolute top-1/2 left-1/2 aspect-[9/16] w-[min(100cqw,56.25cqh)] -translate-x-1/2 -translate-y-1/2 overflow-hidden text-[10px] font-medium text-white"
  >
    <div
      class="absolute top-[8%] right-[6%] h-[10%] w-[66%] border border-dashed border-amber-200/95 bg-amber-300/5"
    >
      <span
        class="absolute -top-px -right-px -translate-y-full rounded-t-sm bg-black/80 px-1 text-amber-100"
        >장소명</span
      >
    </div>
    <div
      class="absolute inset-x-[6%] top-[43%] h-[14%] border border-dashed border-white/90"
    >
      <span
        class="absolute -top-px -left-px -translate-y-full rounded-t-sm bg-black/80 px-1"
        >제목</span
      >
    </div>
    <div
      class="absolute inset-x-[6%] top-[73%] h-[14%] border border-dashed border-system-blue bg-system-blue/5"
    >
      <span
        class="absolute -bottom-px -left-px translate-y-full rounded-b-sm bg-black/80 px-1 text-system-blue-contrast"
        >자막</span
      >
    </div>
  </div>
</template>

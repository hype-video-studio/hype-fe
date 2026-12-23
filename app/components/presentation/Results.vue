<script setup lang="ts">
import { ArrowRight, Play, X } from '@lucide/vue';

const reels = [
  {
    id: 'creation',
    title: '채팅에서 영상까지',
    category: '서비스 시연',
    duration: '00:27'
  },
  {
    id: 'ssafy',
    title: 'SSAFY 교육생의 하루',
    category: '교육 홍보',
    duration: '00:30'
  },
  {
    id: 'cheonggye',
    title: '청계천의 밤',
    category: '관광 홍보',
    duration: '00:30'
  }
];

const previews = useTemplateRef<HTMLVideoElement[]>('previews');
const dialog = useTemplateRef('dialog');
const player = useTemplateRef('player');
const selected = ref(reels[0]);
let observer: IntersectionObserver | undefined;
const visible = new Set<HTMLVideoElement>();

function syncPreviews() {
  for (const video of previews.value ?? []) {
    if (
      visible.has(video) &&
      !dialog.value?.open &&
      !document.hidden &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      void video.play().catch(() => {});
    } else video.pause();
  }
}

onMounted(() => {
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const video = entry.target as HTMLVideoElement;
        if (entry.intersectionRatio >= 0.5) visible.add(video);
        else visible.delete(video);
      }
      syncPreviews();
    },
    { threshold: 0.5 }
  );
  previews.value?.forEach((video) => observer?.observe(video));
  document.addEventListener('visibilitychange', syncPreviews);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  document.removeEventListener('visibilitychange', syncPreviews);
});

function openReel(reel: (typeof reels)[number]) {
  const video = player.value;
  if (!video) return;
  selected.value = reel;
  dialog.value?.showModal();
  syncPreviews();
  video.src = '/edit/' + reel.id + '.mp4';
  void video.play().catch(() => {});
}

function closeReel() {
  player.value?.pause();
  syncPreviews();
}
</script>

<template>
  <div class="text-center tracking-tight">
    <h2
      class="text-2xl leading-tight font-bold text-balance sm:text-3xl lg:text-4xl"
    >
      한 줄의 아이디어가 <span class="text-system-blue">영상이 되기까지</span>
    </h2>
    <div
      class="mx-auto mt-[clamp(16px,3.5cqh,48px)] grid max-w-lg grid-cols-2 items-center gap-3 md:w-[min(100%,117cqh,1320px)] md:max-w-none md:grid-cols-[1fr_0.35fr_1fr_1fr] md:gap-x-[2%] md:gap-y-4"
    >
      <h3
        class="col-span-2 text-lg font-semibold text-zinc-300 md:col-span-1 xl:text-xl"
      >
        제작 과정
      </h3>
      <ArrowRight
        aria-hidden="true"
        class="col-span-2 row-start-3 size-7 rotate-90 justify-self-center text-system-blue md:col-span-1 md:col-start-2 md:row-start-2 md:size-10 md:rotate-0"
        :stroke-width="1.5"
      />
      <h3
        class="col-span-2 row-start-4 flex items-center gap-4 text-lg font-semibold text-system-blue-contrast before:h-px before:flex-1 before:bg-linear-to-r before:from-transparent before:to-system-blue/50 after:h-px after:flex-1 after:bg-linear-to-l after:from-transparent after:to-system-blue/50 md:col-start-3 md:row-start-1 xl:text-xl"
      >
        완성 영상
      </h3>
      <button
        v-for="reel in reels"
        :key="reel.id"
        type="button"
        aria-haspopup="dialog"
        :aria-label="reel.title + ' 재생'"
        class="group @container relative aspect-[9/16] w-full cursor-pointer overflow-hidden rounded-[22px] bg-black text-left text-white outline-offset-2 transition-transform duration-300 hover:scale-[1.015] focus-visible:outline-system-blue motion-reduce:transform-none"
        :class="
          reel.id === 'creation'
            ? 'col-span-2 row-start-2 max-w-[62%] justify-self-center md:col-span-1 md:max-w-none'
            : 'row-start-5 md:row-start-2'
        "
        @click="openReel(reel)"
      >
        <video
          ref="previews"
          muted
          loop
          playsinline
          preload="none"
          :src="'/edit/preview-' + reel.id + '.mp4'"
          :poster="'/images/presentation/' + reel.id + '.webp'"
          aria-hidden="true"
          class="absolute inset-0 size-full object-cover"
        ></video>
        <span
          class="absolute inset-0 rounded-[inherit] bg-linear-to-t from-black/95 via-black/55 via-12% to-transparent to-36% ring-1 ring-white/15 ring-inset group-hover:ring-white/40"
        ></span>
        <span
          class="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 p-[7%]"
        >
          <span>
            <span
              class="mb-1 block text-xs font-medium text-white/75 xl:text-sm"
              >{{ reel.category }} · {{ reel.duration }}</span
            >
            <span
              class="block text-[clamp(14px,7cqw,24px)] leading-tight font-semibold"
              >{{ reel.title }}</span
            >
          </span>
          <span
            class="grid size-[clamp(30px,14cqw,44px)] [@container(width<200px)]:absolute [@container(width<200px)]:right-2 [@container(width<200px)]:-top-8 shrink-0 place-items-center rounded-full border border-white/30 bg-white/15 backdrop-blur-md transition-colors group-hover:bg-system-blue"
            ><Play class="size-4 fill-current"
          /></span>
        </span>
      </button>
    </div>
    <dialog
      ref="dialog"
      :aria-label="selected?.title"
      class="fixed inset-0 m-auto overflow-hidden rounded-2xl bg-black text-white backdrop:bg-black/85 backdrop:backdrop-blur-md"
      @close="closeReel"
    >
      <video
        ref="player"
        controls
        playsinline
        :aria-label="selected?.title"
        class="aspect-[9/16] h-[min(90dvh,160vw)]"
      />
      <button
        type="button"
        aria-label="영상 닫기"
        class="absolute top-3 right-3 grid size-10 cursor-pointer place-items-center rounded-full bg-black/60"
        @click="dialog?.close()"
      >
        <X class="size-5" />
      </button>
    </dialog>
  </div>
</template>

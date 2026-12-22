<script setup lang="ts">
import {
  ArrowDown,
  Clapperboard,
  FileText,
  FolderSearch,
  Captions,
  AudioLines,
  RefreshCw,
  MonitorPlay,
  PencilLine,
  Play,
  X,
  Image,
  Lightbulb,
  Mic,
  Music,
  Scissors,
  Sparkles
} from '@lucide/vue';

const preview = useTemplateRef('preview');
const video = useTemplateRef('video');

function playResult() {
  preview.value?.showModal();
  void video.value?.play().catch(() => {
    // Native controls remain available if the browser blocks playback.
  });
}

const editingSteps = [
  { icon: RefreshCw, label: '부족한 소재 다시 제작' },
  { icon: Scissors, label: '장면 순서와 길이 편집' },
  { icon: Captions, label: '자막 입력 · 타이밍 조정' },
  { icon: AudioLines, label: '음량과 효과음 조절' },
  { icon: Clapperboard, label: '영상 렌더링' },
  { icon: MonitorPlay, label: '결과 검토' },
  { icon: PencilLine, label: '수정할 장면 다시 편집' },
  { icon: RefreshCw, label: '다시 렌더링' }
];

const materials = [
  { icon: Image, label: '이미지 생성' },
  { icon: Mic, label: '내레이션 녹음' },
  { icon: Music, label: '배경음악 선택' }
];
</script>

<template>
  <div
    class="mx-auto flex w-full max-w-6xl flex-1 flex-col text-center tracking-tight"
  >
    <h2
      class="text-[clamp(20px,6vw,24px)] leading-tight font-bold sm:text-3xl lg:text-4xl"
    >
      주제 선정부터 영상 생성까지,
      <span class="block text-system-blue sm:inline">AI와의 대화로</span>
    </h2>
    <div
      class="mt-[clamp(24px,5cqh,64px)] grid flex-1 gap-y-6 md:grid-cols-2 md:divide-x md:divide-white/10"
    >
      <div class="flex flex-col items-center md:px-5">
        <h3 class="mb-5 text-lg font-semibold text-zinc-400 lg:text-xl">
          사용 전
        </h3>
        <div
          class="relative h-[420px] w-full max-w-md overflow-hidden mask-b-from-75% mask-b-to-100% md:-mb-10 md:h-auto md:flex-1"
        >
          <div
            class="absolute inset-x-0 top-0 flex flex-col items-center text-sm font-medium text-zinc-200 lg:text-base [&_svg]:size-5 [&>div]:flex [&>div]:min-h-[clamp(32px,5cqh,52px)] [&>div]:w-2/3 [&>div]:items-center [&>div]:justify-center [&>div]:gap-2 [&>div]:rounded-xl [&>div]:border [&>div]:border-white/10 [&>div]:bg-white/5 [&>svg]:my-[clamp(1px,0.4cqh,6px)] [&>svg]:text-zinc-500"
          >
            <div><Lightbulb />주제 선정</div>
            <ArrowDown />
            <div><FolderSearch />참고 자료 조사</div>
            <ArrowDown />
            <div><FileText />장면 구성 · 대본 작성</div>
            <span class="h-3 border-l border-zinc-600"></span>
            <span
              class="h-4 w-2/3 rounded-t-lg border-x border-t border-zinc-600 after:mx-auto after:block after:h-full after:w-px after:bg-zinc-600"
            ></span>
            <ul class="grid w-full grid-cols-3">
              <li
                v-for="{ icon, label } in materials"
                :key="label"
                class="mx-1 flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-1 py-2 text-xs sm:text-sm lg:text-base"
              >
                <component :is="icon" class="text-zinc-400" />{{ label }}
              </li>
            </ul>
            <span
              class="h-4 w-2/3 rounded-b-lg border-x border-b border-zinc-600 after:mx-auto after:block after:h-full after:w-px after:bg-zinc-600"
            ></span>
            <template v-for="{ icon, label } in editingSteps" :key="label">
              <ArrowDown />
              <div><component :is="icon" />{{ label }}</div>
            </template>
          </div>
          <div
            aria-hidden="true"
            class="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-b from-transparent to-[#17171c]/60 mask-t-from-45% mask-t-to-100% backdrop-blur-[5px]"
          ></div>
        </div>
      </div>
      <div class="flex flex-col items-center self-start md:px-5">
        <h3 class="mb-5 text-lg font-semibold text-system-blue lg:text-xl">
          Hype 사용 후
        </h3>
        <div
          class="flex w-full max-w-md flex-col gap-[clamp(6px,1.3cqh,16px)] text-left text-sm leading-snug lg:text-base xl:text-lg"
        >
          <p
            class="self-end rounded-2xl rounded-br-sm bg-[#193f76] px-4 py-[clamp(6px,1.1cqh,12px)]"
          >
            SSAFY를 어떻게 소개하면 좋을까?
          </p>
          <p
            class="flex items-start gap-2 self-start rounded-2xl rounded-bl-sm bg-white/5 px-4 py-[clamp(6px,1.1cqh,12px)]"
          >
            <Sparkles class="mt-1 size-5 shrink-0 text-system-blue" />
            교육생의 하루를 30초 영상으로 담아 볼까요?
          </p>
          <p
            class="self-end rounded-2xl rounded-br-sm bg-[#193f76] px-4 py-[clamp(6px,1.1cqh,12px)]"
          >
            좋아, 자막과 음악도 넣어 줘.
          </p>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label="SSAFY 홍보 영상 재생"
            class="group flex w-full cursor-pointer items-center gap-4 rounded-2xl rounded-bl-sm bg-white/5 p-2 text-left transition-colors hover:bg-white/10 focus-visible:outline-system-blue"
            @click="playResult"
          >
            <span
              class="relative grid aspect-[9/16] h-[clamp(96px,17cqh,208px)] shrink-0 place-items-center overflow-hidden rounded-xl"
            >
              <img
                src="/images/presentation/ssafy.webp"
                alt=""
                class="absolute size-full object-cover"
              />
              <span
                class="relative grid size-9 place-items-center rounded-full bg-black/55 text-white group-hover:bg-system-blue"
              >
                <Play class="size-4 fill-current" />
              </span>
            </span>
            <span>
              <span class="block font-semibold"
                >SSAFY 홍보 영상이 완성됐어요.</span
              >
              <span class="mt-2 flex items-center gap-2 text-sm text-zinc-300"
                ><AudioLines class="size-4 text-system-blue-contrast" />음악
                포함 · 00:30</span
              >
            </span>
          </button>
          <dialog
            ref="preview"
            aria-label="SSAFY 홍보 영상"
            class="fixed inset-0 m-auto overflow-hidden rounded-2xl bg-black text-white backdrop:bg-black/80"
            @close="video?.pause()"
          >
            <video
              ref="video"
              controls
              playsinline
              preload="none"
              poster="/images/presentation/ssafy.webp"
              :src="'/edit/ssafy.mp4'"
              aria-label="SSAFY 완성 영상"
              class="aspect-[9/16] h-[min(88dvh,160vw)]"
            />
            <button
              type="button"
              aria-label="영상 닫기"
              class="absolute top-3 right-3 grid size-10 cursor-pointer place-items-center rounded-full bg-black/60"
              @click="preview?.close()"
            >
              <X class="size-5" />
            </button>
          </dialog>
        </div>
        <ArrowDown class="my-[clamp(4px,1cqh,12px)] size-5 text-system-blue" />
        <div
          class="flex w-full max-w-sm items-center justify-center gap-2 rounded-xl bg-[color-mix(in_srgb,var(--color-system-blue)_80%,black)] px-3 py-[clamp(10px,1.6cqh,16px)] text-base font-bold text-white lg:text-lg"
        >
          <Clapperboard class="size-5" />AI가 소재와 영상을 한 번에 생성
        </div>
      </div>
    </div>
  </div>
</template>

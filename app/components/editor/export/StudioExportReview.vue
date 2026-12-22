<script setup lang="ts">
import { downloadBlob } from '~/utils/editor/download';
import { useEditorClock } from '~/composables/editor/useEditorClock';

import {
  ArrowDownToLine,
  Clapperboard,
  Captions,
  AudioLines,
  LoaderCircle,
  X
} from '@lucide/vue';
import { computed, ref } from 'vue';
import GenerationTime from '~/components/editor/GenerationTime.vue';
import { exportEstimate } from '~/utils/generation/generation-time';
import { useGenerationTimer } from '~/composables/useGenerationTimer';
import ExportHistory from './ExportHistory.vue';
import type { Script } from '#shared/studio';
import type {
  Arrangement,
  AudioMedia,
  ExportResolution
} from '#shared/studio-audio';
import type { VisualClip } from '#shared/studio-visual';
import type { PictureClip, CaptionCue } from '#shared/studio-timeline';
import {
  locationRanges,
  inspectLayout,
  describeMix,
  projectCredits,
  timeSpan
} from '~/utils/editor/exportDetails';

const { frames: trackFrames, seconds: trackSeconds, canvas } = useEditorClock();
const props = defineProps<{
  script: Script | null;
  studio?: string;
  audio: Arrangement;
  media: AudioMedia[];
  original: string | null;
  clips: PictureClip[];
  shots: number;
  layers: VisualClip[];
  replacements: number;
  cues: CaptionCue[];
  sourceLabels: boolean;
  previewHidden: boolean;
  dirty: boolean;
  busy: boolean;
  mixing: boolean;
  conflict: boolean;
  error: string;
}>();
const emit = defineEmits<{
  save: [burn: boolean, bundle: boolean, resolution: ExportResolution];
  inspect: [frame: number];
}>();
const dialog = ref<HTMLDialogElement>();
const history = ref(false),
  bundle = ref(false);
const mix = computed(() =>
  describeMix(
    props.audio,
    props.media,
    Boolean(props.original),
    props.script?.cuts.some((c) => c.sourceSound)
      ? locationRanges(props.script.cuts, props.clips)
      : undefined,
    trackFrames.value
  )
);
const credits = computed(() => projectCredits(props.script));
const burn = ref(true);
const resolution = ref<ExportResolution>(props.studio ? 'FHD' : 'HD');
const hasTimeline = computed(() => props.clips.length > 0);
const output = computed<ExportResolution>(() =>
  hasTimeline.value ? resolution.value : 'HD'
);
function dimensions(short: number, long: number) {
  return canvas.value === 'LANDSCAPE'
    ? long + ' × ' + short
    : short + ' × ' + (canvas.value === 'SQUARE' ? short : long);
}
const sizes = computed(
  () =>
    [
      { id: 'FHD', pixels: dimensions(1080, 1920) },
      { id: 'HD', pixels: dimensions(720, 1280) }
    ] as const
);
const captions = computed(() => props.cues.length);
const overlays = computed(() => props.layers.length);
const masksFaces = computed(() =>
  props.clips.some((c) => c.look?.mosaic === 'FACES')
);
const notes = computed(() =>
  inspectLayout(
    burn.value ? props.cues : [],
    props.layers,
    props.sourceLabels || credits.value.sample
  )
);
const seconds = useGenerationTimer(() => props.busy);
const tried = ref(false);
defineExpose({
  show() {
    tried.value = false;
    history.value = false;
    dialog.value?.showModal();
  },
  close() {
    dialog.value?.close();
  }
});
function saveCredits() {
  const lines = [
    props.script?.title,
    '프로젝트에 사용한 사진 출처',
    ...credits.value.items
  ];
  downloadBlob(
    new Blob(['\uFEFF' + lines.join('\n\n') + '\n'], {
      type: 'text/plain;charset=utf-8'
    }),
    'Hype 사진 출처.txt'
  );
}
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="export-title"
    class="fixed inset-0 m-auto w-[min(520px,94vw)] overflow-hidden rounded-2xl border border-white/15 shadow-xl"
  >
    <div class="flex max-h-[92dvh] flex-col">
      <header
        class="flex shrink-0 items-center gap-3 border-b border-white/10 py-3 pr-2 pl-5"
      >
        <h2 id="export-title" class="flex-1 text-lg font-bold">
          {{ history ? '내보낸 기록' : '내보내기 확인' }}
        </h2>
        <button
          v-if="studio"
          :disabled="busy"
          type="button"
          class="min-h-10 text-sm font-medium text-system-blue-contrast underline-offset-4 hover:underline disabled:opacity-50"
          @click="history = !history"
        >
          {{ history ? '새로 저장' : '내보낸 기록' }}
        </button>
        <button
          type="button"
          class="grid size-10 place-items-center rounded-lg hover:bg-zinc-800"
          aria-label="닫기"
          @click="dialog?.close()"
        >
          <X :size="19" />
        </button>
      </header>
      <ExportHistory
        v-if="history && studio"
        :studio="studio"
        :title="script?.title ?? ''"
      />
      <template v-else>
        <div
          class="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-5 text-sm leading-relaxed text-zinc-300"
        >
          <div>
            <h3 class="mb-1 text-base font-semibold break-words text-white">
              {{ script?.title || '편집 영상' }}
            </h3>
            <p
              class="flex flex-wrap items-center gap-x-2 text-[15px] font-medium text-system-blue-contrast tabular-nums"
            >
              <span
                >MP4 · {{ Number(trackSeconds.toFixed(2)) }}초 · 24 fps</span
              >
              <span v-if="!hasTimeline">{{ dimensions(720, 1280) }}</span>
            </p>
            <p class="mt-1 flex items-center gap-2">
              <Clapperboard :size="16" />장면 {{ shots }}개<span
                v-if="replacements"
                >교체 {{ replacements }}개</span
              ><span v-if="overlays">겹치기 {{ overlays }}개</span>
            </p>
          </div>
          <p
            v-if="masksFaces"
            class="rounded-lg border border-amber-200/20 bg-amber-100/5 px-3 py-2 text-amber-100"
          >
            멀거나 가려진 얼굴은 모자이크에서 빠질 수 있어요. 내보내기 전 해당
            장면을 재생해 확인해 주세요.
          </p>
          <fieldset v-if="hasTimeline" :disabled="busy" class="min-w-0">
            <legend class="mb-2 font-semibold text-white">저장 해상도</legend>
            <div class="grid grid-cols-2 gap-2">
              <label
                v-for="size in sizes"
                :key="size.id"
                class="flex min-h-14 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-system-blue"
                :class="
                  resolution === size.id
                    ? 'border-system-blue bg-system-blue/10 text-white'
                    : 'border-white/15 hover:bg-white/5'
                "
              >
                <input
                  v-model="resolution"
                  :value="size.id"
                  name="export-size"
                  type="radio"
                  class="size-4 shrink-0 accent-system-blue"
                />
                <span class="min-w-0 leading-tight">
                  <strong class="block text-sm">{{ size.id }}</strong>
                  <span
                    class="text-xs whitespace-nowrap text-zinc-300 tabular-nums"
                    >{{ size.pixels }}</span
                  >
                </span>
              </label>
            </div>
            <p class="mt-2 text-xs leading-5 text-zinc-300" aria-live="polite">
              {{
                resolution === 'FHD'
                  ? 'FHD 원본이 있으면 그대로 사용하고, HD 영상은 확대해요. 자막은 FHD로 그려요. 저장 시간과 파일 크기가 늘 수 있어요.'
                  : '편집 화면과 같은 해상도로 빠르게 저장해요.'
              }}
            </p>
          </fieldset>
          <div class="border-t border-white/10 pt-4">
            <h3 class="mb-2 flex items-center gap-2 font-semibold text-white">
              <AudioLines :size="17" />최종 소리
            </h3>
            <p>
              {{
                !original
                  ? '원본 무음'
                  : mix.original
                    ? original + ' 포함'
                    : '원본 소리 끔'
              }}
              · 추가 음악 {{ mix.active }}개 재생
            </p>
            <p
              v-if="mix.location.length"
              class="mt-1 text-system-blue-contrast"
            >
              현장음 구간 {{ mix.location.join(', ') }}
            </p>
            <ul
              v-if="mix.tracks.length"
              class="my-2 divide-y divide-slate-700 rounded-lg bg-[#17171c] px-3"
            >
              <li
                v-for="track in mix.tracks"
                :key="track.id"
                class="flex flex-wrap items-center justify-between gap-x-2 py-1.5"
              >
                <span class="min-w-0 truncate text-white" :title="track.name">{{
                  track.name
                }}</span>
                <span class="shrink-0 tabular-nums"
                  >{{ timeSpan(track.start, track.end) }} ·
                  {{ track.volume ? track.volume + '%' : '음소거' }}</span
                >
              </li>
            </ul>
            <p v-if="mix.silent" class="mt-1.5 text-amber-200">
              영상 전체가 무음으로 저장돼요.
            </p>
            <p v-else-if="mix.gaps.length" class="mt-1.5 text-amber-200">
              무음 구간 {{ mix.gaps.join(', ') }}
            </p>
            <p
              v-if="mix.overlaps.length"
              class="mt-1.5 text-system-blue-contrast"
            >
              소리가 겹치는 구간 {{ mix.overlaps.join(', ') }}
            </p>
          </div>
          <div class="border-t border-white/10 pt-4">
            <h3 class="flex items-center gap-2 font-semibold text-white">
              <Captions :size="17" />{{
                captions ? '자막 ' + captions + '개' : '추가 자막 없음'
              }}
            </h3>
            <fieldset v-if="captions" :disabled="busy" class="mt-2">
              <legend class="sr-only">자막 저장 방식</legend>
              <label
                class="flex min-h-10 cursor-pointer items-center gap-2 text-white"
                ><input
                  v-model="burn"
                  name="embed"
                  type="radio"
                  :value="true"
                  class="size-4 accent-system-blue"
                />영상에 자막 입히기</label
              >
              <label
                class="flex min-h-10 cursor-pointer items-center gap-2 text-white"
                ><input
                  v-model="burn"
                  name="embed"
                  type="radio"
                  :value="false"
                  class="size-4 accent-system-blue"
                />MP4와 자막 따로 저장
                <span class="text-xs text-system-blue-contrast"
                  >빠른 저장</span
                ></label
              >
              <p v-if="previewHidden && burn" class="mb-1 text-amber-200">
                미리보기에서 숨긴 자막도 영상에 들어가요.
              </p>
              <p>
                {{
                  bundle
                    ? 'ZIP에 별도 VTT도 포함해요.'
                    : '저장 후 편집기에서 VTT도 받을 수 있어요.'
                }}
              </p>
            </fieldset>
            <p v-if="!captions || !burn" class="mt-1">
              원본에 이미 들어 있는 글자는 그대로 남아요.
            </p>
          </div>
          <section
            v-if="notes.length"
            class="space-y-2 rounded-lg border border-amber-300/30 bg-amber-300/5 p-3 text-amber-100"
          >
            <h3 class="font-semibold">화면 점검 {{ notes.length }}곳</h3>
            <button
              v-for="(note, i) in notes"
              :key="i"
              type="button"
              :disabled="busy"
              class="block w-full border-t border-amber-100/20 pt-2 text-left"
              @click="
                dialog?.close();
                emit('inspect', Math.floor((note.frame + note.end - 1) / 2));
              "
            >
              <span class="block">{{ note.reason }}</span><span
                class="underline underline-offset-4"
                >{{ timeSpan(note.frame, note.end) }} 확인하기</span
              >
            </button>
          </section>
          <div
            v-if="credits.items.length || credits.sample"
            class="flex flex-wrap items-center gap-x-4 border-t border-white/10 pt-2 text-system-blue-contrast"
          >
            <a
              v-if="credits.sample"
              download
              href="/edit/gyeongju-credits.txt"
              class="py-2 underline underline-offset-4"
              >경주 촬영·음악 출처 받기</a
            >
            <button
              v-if="credits.items.length"
              type="button"
              class="py-2 underline underline-offset-4"
              @click="saveCredits"
            >
              사진 출처 {{ credits.items.length }}건 받기
            </button>
          </div>
        </div>
        <div class="shrink-0 border-t border-white/10 bg-[#1c1c1e] p-4">
          <GenerationTime
            class="mb-2"
            :estimate="exportEstimate(output === 'FHD', trackSeconds)"
            :elapsed="seconds"
            label="영상 저장 예상"
          />
          <p
            v-if="busy"
            role="status"
            class="mb-3 flex items-center gap-2 text-sm text-system-blue-contrast"
          >
            <LoaderCircle class="motion-safe:animate-spin" :size="15" />{{
              mixing ? 'MP4 만드는 중' : '변경 사항 저장 중'
            }}
          </p>
          <p
            v-else-if="tried && error"
            role="alert"
            class="mb-3 text-sm text-rose-200"
          >
            {{ error }}
          </p>
          <p v-else-if="dirty" class="mb-3 text-sm text-zinc-300">
            저장하지 않은 편집 내용도 함께 저장해요.
          </p>
          <label
            v-if="studio"
            class="mb-1.5 flex min-h-9 cursor-pointer items-center gap-2 text-sm text-slate-200"
            ><input
              type="checkbox"
              v-model="bundle"
              :disabled="busy"
              class="size-4 accent-system-blue"
            />ZIP으로 묶기
            <span class="text-xs text-zinc-300"
              >MP4{{ captions ? ' · VTT' : ''
              }}{{
                credits.items.length || credits.sample ? ' · 출처' : ''
              }}</span
            ></label
          >
          <div class="flex items-center justify-end gap-2">
            <button
              type="button"
              class="hype-secondary"
              @click="dialog?.close()"
            >
              {{ busy ? '창만 닫기' : '편집으로' }}
            </button>
            <button
              type="button"
              class="hype-primary"
              :disabled="busy || conflict"
              @click="
                tried = true;
                emit('save', burn, Boolean(studio && bundle), output);
              "
            >
              <ArrowDownToLine :size="16" />{{
                busy ? '처리 중' : studio && bundle ? 'ZIP 저장' : 'MP4 저장'
              }}
            </button>
          </div>
        </div>
      </template>
    </div>
  </dialog>
</template>

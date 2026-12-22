<script setup lang="ts">
import { isTextCard } from '#shared/studio';
import { scores } from '~/utils/device/presets';
import StudioPlaces from './StudioPlaces.vue';
import ScriptEditActions from './ScriptEditActions.vue';
import { shallowRef, useId, watch, onMounted, computed } from 'vue';
import {
  ArrowLeftRight,
  ArrowUpRight,
  LoaderCircle,
  Upload
} from '@lucide/vue';
import { timecode, type Script, type ScriptCut } from '#shared/studio';
import StudioPhotoChoices from '~/components/editor/StudioPhotoChoices.vue';
import type { ScriptDraft } from '#shared/studio';
import { storyboardPositions, scriptChanged } from '#shared/storyboard';
import type { ScriptSegment } from '#shared/studio-timeline';
import { EDITOR_FPS } from '#shared/studio-audio';
const field =
  'mt-1 block w-full rounded-md border border-(--edit-separator) bg-black/20 px-2 py-1.5 text-sm text-[CanvasText] outline-offset-2 focus-visible:outline-(--edit-accent)';
const label = 'block text-xs text-(--edit-secondary)';
const editButton =
  'min-h-8 shrink-0 cursor-pointer rounded-sm px-2 text-xs text-(--edit-accent) focus-visible:outline-(--edit-accent) disabled:cursor-default disabled:opacity-45';
type Props = {
  script: Script;
  direction?: string | null;
  active: number;
  order?: number[];
  segments?: ScriptSegment[];
  revision: string | null;
  draft: ScriptDraft | null;
  editable: boolean;
  preparing: boolean;
  photoStage?: string;
  saving: boolean;
  error: string;
  lyrics: boolean;
  music: boolean;
  local?: boolean;
  production?: boolean;
  studioUrl: string;
  photoSource: (index: number) => string | null;
  onPhotoError: (index: number) => void;
  optionsUrl?: string;
  onChoosePhoto: (
    index: number,
    id: string,
    revision: string
  ) => Promise<boolean>;
  onUploadPhoto: (
    index: number,
    file: File,
    revision: string
  ) => Promise<string | null>;
  onSelect: (seconds: number) => void;
  onEdit: (draft: ScriptDraft | null) => void;
  onSave: (script: Script, revision: string | null) => Promise<string | null>;
};
const props = defineProps<Props>();
const id = useId();
const places = shallowRef<InstanceType<typeof StudioPlaces>>();
defineExpose({
  finishEdit,
  focusCut: (index: number) => {
    const button = document.getElementById(`${id}-cut-${index}`);
    button?.closest('li')?.scrollIntoView({ block: 'nearest' });
    button?.focus({ preventScroll: true });
  }
});
const target = computed(() =>
  props.draft?.kind === 'cut'
    ? props.draft.values.startSecond
    : props.draft?.kind
);
const previousTarget = shallowRef(target.value);
const photoCut = shallowRef<number | null>(null);
const undoPhoto = shallowRef<{ index: number; revision: string | null } | null>(
  null
);
function rememberPhoto(index: number, previous: ScriptCut) {
  undoPhoto.value =
    previous.photo && !isTextCard(previous.photo.url)
      ? { index, revision: props.revision }
      : null;
}
async function restorePhoto(index: number) {
  if (!props.revision || props.saving) return;
  if (await props.onChoosePhoto(index, 'previous', props.revision)) {
    undoPhoto.value = null;
    photoError.value = null;
  } else
    photoError.value = {
      index,
      message: '이전 사진을 복원하지 못했어요. 최신 대본을 확인해 주세요.'
    };
}
const photoError = shallowRef<{
  index: number;
  message: string;
} | null>(null);
onMounted(() =>
  watch(
    target,
    (target) => {
      const previous = previousTarget.value;
      if (target !== undefined) {
        document.getElementById(`${id}-input-${target}`)?.focus();
      } else if (previous !== undefined) {
        document.getElementById(`${id}-edit-${previous}`)?.focus();
      }
      previousTarget.value = target;
    },
    { immediate: true, flush: 'post' }
  )
);

const editLocked = computed(
  () => Boolean(props.draft) || props.saving || !props.editable
);
const valid = computed(() =>
  props.draft?.kind === 'cut'
    ? [
        props.draft.values.title,
        props.draft.values.place,
        props.draft.values.scene,
        props.draft.values.motion
      ].every((value) => value.trim())
    : Boolean(props.draft?.values.title.trim())
);
function editCut(
  change: Partial<
    Pick<
      ScriptCut,
      'title' | 'place' | 'scene' | 'motion' | 'lyric' | 'continuePrevious'
    >
  >
) {
  if (props.draft?.kind === 'cut')
    props.onEdit({
      ...props.draft,
      values: { ...props.draft.values, ...change }
    });
}
function closeOnEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.isComposing || props.saving) return;
  event.preventDefault();
  props.onEdit(null);
}
function finishEdit() {
  const draft = props.draft;
  if (!draft || !valid.value || !props.editable || props.saving) return;
  if (!scriptChanged(props.script, draft)) {
    props.onEdit(null);
    return;
  }
  const next =
    draft.kind === 'details'
      ? { ...props.script, ...draft.values }
      : {
          ...props.script,
          cuts: props.script.cuts.map((cut) =>
            cut.startSecond === target.value ? draft.values : cut
          )
        };
  void props.onSave(next, draft.revision);
}
function displayTime(frame: number) {
  if (props.segments && !props.editable)
    return Number((frame / EDITOR_FPS).toFixed(2)) + '초';
  const code = timecode(Math.floor(frame / EDITOR_FPS));
  return frame % EDITOR_FPS
    ? code + ':' + String(frame % EDITOR_FPS).padStart(2, '0')
    : code;
}
const positions = computed(
  () =>
    props.segments ??
    storyboardPositions(
      props.script.cuts,
      props.order ?? props.script.cuts.map((_, i) => i)
    ).map(({ index, start }) => {
      const cut = props.script.cuts[index];
      return {
        index,
        startFrame: start * EDITOR_FPS,
        endFrame: (start + cut.endSecond - cut.startSecond) * EDITOR_FPS,
        sourceInFrame: cut.startSecond * EDITOR_FPS
      };
    })
);
const scriptCuts = computed(() =>
  positions.value.map(
    ({ index, startFrame, endFrame, sourceInFrame }, slot) => {
      const saved = props.script.cuts[index];
      const editingCut =
        props.draft?.kind === 'cut' && target.value === saved.startSecond;
      const cut = editingCut ? props.draft.values : saved;
      const placeChanged = cut.place.trim() !== saved.place;
      const replaceReference = placeChanged && saved.photo?.origin !== 'UPLOAD';
      const source = replaceReference ? null : props.photoSource(index);
      const fetchingPhoto =
        (replaceReference && props.saving) || (props.preparing && !saved.photo);
      const photoStatus = replaceReference
        ? props.local
          ? '저장 후 반영'
          : '저장 후 검색'
        : saved.photo
          ? '사진 불러오기 실패'
          : '사용 가능한 사진 없음';
      return {
        saved,
        start: displayTime(startFrame),
        end: displayTime(endFrame),
        targetSeconds: sourceInFrame / EDITOR_FPS,
        row: props.segments ? slot : index,
        index,
        editingCut,
        cut,
        replaceReference,
        source,
        fetchingPhoto,
        photoStatus
      };
    }
  )
);
function editDetails(key: 'title' | 'musicStyle', value: string) {
  const draft = props.draft;
  if (draft?.kind === 'details')
    props.onEdit({
      ...draft,
      values: {
        ...draft.values,
        [key]: value
      }
    });
}
function checkPhoto(image: unknown, index: number) {
  if (
    image instanceof HTMLImageElement &&
    image.complete &&
    image.naturalWidth === 0
  )
    props.onPhotoError(index);
}
</script>
<template>
  <fieldset
    v-if="draft?.kind === 'details'"
    aria-label="영상 정보 수정"
    :disabled="saving"
    class="space-y-2"
  >
    <label :class="label"
      >영상 제목<input
        :id="`${id}-input-details`"
        :class="field"
        :maxlength="100"
        :value="draft.values.title"
        @keydown="closeOnEscape"
        @input="
          editDetails('title', ($event.currentTarget as HTMLInputElement).value)
        "
    /></label>
    <label v-if="music" :class="label"
      >음악 스타일<select
        v-if="local"
        :class="field"
        :value="draft.values.musicStyle"
        @keydown="closeOnEscape"
        @change="
          editDetails(
            'musicStyle',
            ($event.currentTarget as HTMLSelectElement).value
          )
        "
      >
        <option
          v-for="score in scores"
          :key="score.name"
          :value="score.name"
          class="bg-[#26262a] text-white"
        >
          {{ score.name }} · {{ score.bpm }} BPM
        </option>
      </select>
      <input
        v-else
        :class="field"
        :maxlength="180"
        :value="draft.values.musicStyle ?? ''"
        @keydown="closeOnEscape"
        @input="
          editDetails(
            'musicStyle',
            ($event.currentTarget as HTMLInputElement).value
          )
        "
    /></label>
    <ScriptEditActions
      :error="error"
      :saving="saving"
      :can-save="editable && valid"
      @cancel="onEdit(null)"
      @save="finishEdit"
      @keydown="closeOnEscape"
    />
  </fieldset>
  <template v-else
    ><div class="flex items-center justify-between gap-2">
      <h1 class="text-base font-semibold break-keep">{{ script.title }}</h1>
      <button
        v-if="editable"
        :id="`${id}-edit-details`"
        type="button"
        :class="editButton"
        :disabled="editLocked"
        @click="
          () =>
            onEdit({
              kind: 'details',
              values: {
                title: script.title,
                musicStyle: script.musicStyle
              },
              revision
            })
        "
      >
        {{ music ? '제목·음악 수정' : '제목 수정' }}
      </button>
    </div>
    <p
      v-if="music && script.musicStyle"
      class="mt-1 text-xs text-(--edit-secondary) break-keep"
    >
      음악 · {{ script.musicStyle }}
    </p></template
  >
  <p
    v-if="direction"
    class="mt-2 text-sm leading-relaxed whitespace-pre-line break-keep wrap-anywhere text-(--edit-secondary)"
  >
    <strong class="mr-1">추가 지시</strong>{{ direction }}
  </p>
  <ol
    aria-label="전체 영상 대본"
    class="mt-3 divide-y divide-(--edit-separator)"
  >
    <li
      v-for="{
        saved,
        start,
        end,
        row,
        targetSeconds,
        index,
        editingCut,
        cut,
        replaceReference,
        source,
        fetchingPhoto,
        photoStatus
      } in scriptCuts"
      :key="targetSeconds"
      :data-editing-cut="editingCut || undefined"
      class="py-3 first:pt-1"
    >
      <div class="flex items-center gap-2">
        <button
          :id="`${id}-cut-${row}`"
          type="button"
          :aria-current="row === active ? 'true' : undefined"
          class="group flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-sm text-left focus-visible:outline-(--edit-accent) aria-current:text-(--edit-accent)"
          @click="onSelect(targetSeconds)"
        >
          <span
            class="grid aspect-video w-16 shrink-0 place-items-center overflow-hidden rounded-md border border-(--edit-separator) bg-black/20 group-aria-current:border-(--edit-accent) sm:w-20"
            ><img
              v-if="source"
              :src="source"
              :alt="`${saved.place} ${production ? '영상 장면' : isTextCard(saved.photo?.url) ? '기존 글자 카드' : saved.photo?.origin === 'AI' ? 'AI 생성 이미지' : '참조 사진'}`"
              :title="
                production
                  ? '영상 장면'
                  : local
                    ? '장면 사진'
                    : '영상 생성용 참조 사진'
              "
              :width="80"
              :height="45"
              loading="lazy"
              decoding="async"
              class="size-full object-cover"
              :ref="(image) => checkPhoto(image, index)"
              @error="onPhotoError(index)"
            /><template v-else
              ><LoaderCircle
                v-if="fetchingPhoto"
                :size="15"
                :aria-label="photoStage || undefined"
                :aria-hidden="photoStage ? undefined : true"
                class="animate-spin text-(--edit-secondary) motion-reduce:animate-none"
              /><span
                v-else
                class="px-1 text-center text-[10px] leading-3 break-keep text-(--edit-secondary)"
                >{{ photoStatus }}</span
              ></template
            ></span
          ><span class="min-w-0"
            ><span class="block text-sm font-semibold break-keep">{{
              saved.title
            }}</span
            ><span
              class="block text-xs tabular-nums text-(--edit-secondary) whitespace-nowrap"
              ><span>{{ start }}</span
              >–<span>{{ end }}</span></span
            ></span
          ></button
        ><button
          v-if="editable && !editingCut"
          :id="`${id}-edit-${saved.startSecond}`"
          type="button"
          :class="editButton"
          :aria-label="`컷 ${index + 1} 수정`"
          :disabled="editLocked"
          @click="() => onEdit({ kind: 'cut', values: saved, revision })"
        >
          수정
        </button>
      </div>
      <fieldset
        v-if="editingCut"
        :aria-label="`컷 ${index + 1} 수정`"
        :disabled="saving"
        class="mt-2 space-y-2"
      >
        <label :class="label"
          >{{ local ? '컷 제목 · 기본 자막' : '컷 제목'
          }}<input
            :id="`${id}-input-${saved.startSecond}`"
            :class="field"
            :maxlength="60"
            :value="cut.title"
            @keydown="closeOnEscape"
            @input="
              (event) =>
                editCut({
                  title: (event.currentTarget as HTMLInputElement).value
                })
            " /></label
        ><label :class="label"
          >장소<input
            :class="field"
            :maxlength="100"
            :value="cut.place"
            @keydown="closeOnEscape"
            @input="
              (event) =>
                editCut({
                  place: (event.currentTarget as HTMLInputElement).value
                })
            "
        /></label>
        <p
          v-if="
            local &&
            saved.photo?.origin !== 'UPLOAD' &&
            (cut.place.trim() !== saved.place ||
              (!saved.photo?.selected &&
                (cut.scene.trim() !== saved.scene ||
                  cut.motion.trim() !== saved.motion)))
          "
          class="text-xs leading-relaxed text-(--edit-secondary)"
        >
          장소나 시간대가 바뀌면 실제 사진을 먼저 찾아요. 맞는 사진이 없으면
          OpenAI 이미지 생성 비용이 들 수 있어요.
        </p>
        <label :class="label"
          >장면 설명<textarea
            :class="field"
            :maxlength="350"
            :rows="2"
            :value="cut.scene"
            @keydown="closeOnEscape"
            @input="
              (event) =>
                editCut({
                  scene: (event.currentTarget as HTMLInputElement).value
                })
            "
          />
        </label>
        <label :class="label"
          >{{ local ? '연출 메모' : '영상 생성 지시'
          }}<textarea
            :class="field"
            :maxlength="550"
            :rows="3"
            :value="cut.motion"
            @keydown="closeOnEscape"
            @input="
              (event) =>
                editCut({
                  motion: (event.currentTarget as HTMLInputElement).value
                })
            "
          /></label
        ><label
          v-if="index > 0"
          class="flex cursor-pointer items-center gap-2 text-xs text-(--edit-secondary)"
          title="같은 장소에서 시간대가 맞으면 바로 앞 컷의 사진을 공유해요."
          ><input
            type="checkbox"
            :checked="Boolean(cut.continuePrevious)"
            class="accent-(--edit-accent)"
            @keydown="closeOnEscape"
            @input="
              (event) =>
                editCut({
                  continuePrevious: (event.currentTarget as HTMLInputElement)
                    .checked
                })
            "
          />같은 장소에서 동작 이어가기</label
        ><label v-if="lyrics" :class="label"
          >가사<textarea
            :class="field"
            :maxlength="100"
            :rows="2"
            :value="cut.lyric ?? ''"
            @keydown="closeOnEscape"
            @input="
              (event) =>
                editCut({
                  lyric: (event.currentTarget as HTMLInputElement).value
                })
            "
          />
        </label>
        <ScriptEditActions
          :error="error"
          :saving="saving"
          :can-save="editable && valid"
          @cancel="onEdit(null)"
          @save="finishEdit"
          @keydown="closeOnEscape"
        />
      </fieldset>
      <template v-else
        ><div class="mt-1 flex flex-wrap items-center justify-between gap-x-2">
          <p class="text-xs text-(--edit-secondary) break-keep wrap-anywhere">
            {{ saved.place }}
          </p>
          <button
            v-if="local && editable && revision"
            type="button"
            :class="
              editButton +
              ' inline-flex items-center gap-1.5 bg-sky-400/10 hover:bg-sky-400/20'
            "
            :aria-label="`컷 ${index + 1} 장소 교체`"
            :disabled="editLocked"
            aria-haspopup="dialog"
            @click="
              photoCut = null;
              onSelect(targetSeconds);
              places?.open(index);
            "
          >
            <ArrowLeftRight :size="14" aria-hidden="true" /> 장소 교체
          </button>
        </div>
        <p class="mt-1 text-sm leading-relaxed whitespace-pre-wrap break-keep">
          {{ saved.scene }}
        </p>
        <details class="mt-2 text-xs text-(--edit-secondary)">
          <summary
            class="w-fit cursor-pointer rounded-sm focus-visible:outline-(--edit-accent)"
          >
            {{ local ? '연출 메모' : '영상 생성 지시' }}
          </summary>
          <p class="mt-1 leading-relaxed whitespace-pre-wrap break-words">
            {{ saved.motion }}
          </p>
        </details>
        <p
          v-if="lyrics && saved.lyric"
          class="mt-2 text-xs whitespace-pre-wrap break-keep"
        >
          가사 · {{ saved.lyric }}
        </p></template
      ><a
        v-if="saved.photo?.sourceUrl && !replaceReference"
        class="mt-2 inline-flex cursor-pointer flex-wrap items-center gap-x-1 text-xs text-(--edit-secondary) underline underline-offset-4"
        :href="saved.photo.sourceUrl"
        target="_blank"
        rel="noreferrer"
        >{{ saved.photo.credit }} · {{ saved.photo.license }}{{ ' '
        }}<ArrowUpRight :size="12" aria-hidden="true"
      /></a>
      <p
        v-if="isTextCard(saved.photo?.url) && !replaceReference"
        class="mt-2 text-xs text-sky-200"
      >
        기존 글자 카드<span v-if="editable">
          · ‘사진 후보 보기’에서 실제 사진이나 AI 이미지로 교체하거나 내 사진을
          올릴 수 있어요.</span
        >
      </p>
      <p
        v-else-if="saved.photo?.origin && !replaceReference"
        class="mt-2 text-xs text-(--edit-secondary)"
      >
        {{
          saved.photo.origin === 'AI'
            ? 'AI 생성 이미지 · OpenAI'
            : '내 사진 · 직접 업로드'
        }}
      </p>
      <a
        v-if="saved.photo?.licenseUrl && !replaceReference"
        :href="saved.photo.licenseUrl"
        target="_blank"
        rel="noreferrer"
        class="ml-2 text-xs text-(--edit-secondary) underline underline-offset-4"
        >이용 조건</a
      >
      <div v-if="optionsUrl && revision && editable && !draft" class="mt-1">
        <div class="flex flex-wrap items-center gap-x-4">
          <button
            type="button"
            :aria-expanded="photoCut === saved.startSecond"
            :aria-label="`컷 ${index + 1} ${photoCut === saved.startSecond ? '사진 후보 닫기' : '사진 후보 보기'}`"
            class="min-h-8 cursor-pointer rounded-sm text-xs text-(--edit-accent) focus-visible:outline-(--edit-accent)"
            :disabled="saving"
            @click="
              () =>
                (photoCut =
                  photoCut === saved.startSecond ? null : saved.startSecond)
            "
          >
            {{
              photoCut === saved.startSecond
                ? '사진 후보 닫기'
                : '사진 후보 보기'
            }}</button><label
            class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-sm text-xs text-(--edit-accent) focus-within:outline-2"
            ><Upload :size="12" aria-hidden="true" /> 내 사진 올리기<input
              type="file"
              class="sr-only"
              accept="image/jpeg,image/png"
              :disabled="saving"
              :aria-label="`컷 ${index + 1} 내 사진 올리기`"
              @change="
                async (event) => {
                  const file = (event.currentTarget as HTMLInputElement)
                    .files?.[0];
                  (event.currentTarget as HTMLInputElement).value = '';
                  if (!file) return;
                  if (!revision) return;
                  photoError = null;
                  const message = await onUploadPhoto(index, file, revision);
                  if (message) photoError = { index, message };
                  else {
                    photoCut = null;
                    rememberPhoto(index, saved);
                  }
                }
              "
          /></label>
          <button
            v-if="undoPhoto?.index === index && undoPhoto.revision === revision"
            type="button"
            :disabled="saving"
            class="text-sm text-sky-200 underline"
            @click="restorePhoto(index)"
          >
            이전 사진 복원
          </button>
        </div>
        <p
          v-if="photoError?.index === index"
          role="alert"
          class="text-xs text-red-300"
        >
          {{ photoError.message }}
        </p>
        <StudioPhotoChoices
          v-if="photoCut === saved.startSecond"
          :key="`${optionsUrl}:${index}:${revision}`"
          :url="optionsUrl + '/photos/' + index"
          :revision="revision"
          :local="local"
          :saving="saving"
          :selectedUrl="saved.photo?.url"
          :onChoose="
            async (id) => {
              if (!revision) return false;
              const applied = await onChoosePhoto(index, id, revision);
              if (applied) {
                photoCut = null;
                rememberPhoto(index, saved);
              }
              return applied;
            }
          "
        />
      </div>
    </li>
  </ol>
  <StudioPlaces
    v-if="local && revision"
    ref="places"
    :key="studioUrl"
    :url="studioUrl"
    :script="script"
    :revision="revision"
    :busy="editLocked"
    :on-save="onSave"
  />
</template>

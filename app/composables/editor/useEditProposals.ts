import { computed, shallowRef, watch, type Ref } from 'vue';
import type { Operation } from '~/utils/editor/assistant/operation';
import { EDITOR_FPS, TOTAL_FRAMES, sameAudioEdit } from '#shared/studio-audio';
import { samePictureEdit } from '#shared/studio-timeline';
import type { EditContext } from '~/utils/editor/assistant/context';
import { buildPlan, type EditPlan } from '~/utils/editor/assistant/plan';
import type { StudioPlayback } from './useStudioPlayback';
import type { StudioTimeline } from './useStudioTimeline';

export function useEditProposals(
  timeline: StudioTimeline,
  player: StudioPlayback,
  proposal: Ref<EditPlan | null>,
  before: Ref<boolean>,
  feedback: (text: string) => void
) {
  const {
    pictureTimeline: picture,
    audioEditor: audio,
    captions,
    historyTrack,
    timelineHistory,
    timelineBusy
  } = timeline;
  const { audioFrame, stopPlayback, seek } = player;
  const frame = computed(() =>
    Math.min(
      (picture.draft?.durationFrames ?? TOTAL_FRAMES) - 1,
      audioFrame.value
    )
  );
  const blocked = computed(() => {
    if (picture.conflict || audio.conflict)
      return '다른 창에서도 편집 중이에요. 타임라인에서 변경 내용을 먼저 확인해 주세요.';
    if (captions.captionChanged.value)
      return '직접 쓰던 자막이 있어요. 타임라인에서 자막 ＋를 눌러 입력을 마쳐 주세요.';
    if (timelineBusy.value || player.preparingPicture.value)
      return '현재 작업을 마친 뒤 다시 요청해 주세요.';
    if (picture.loading || audio.loading)
      return '영상과 음악을 불러오고 있어요.';
    if (!picture.draft || !picture.view)
      return picture.error || '지금은 이 영상의 타임라인을 열 수 없어요.';
    return '';
  });
  function context(): EditContext {
    if (blocked.value || !picture.view || !picture.draft)
      throw Error(blocked.value);
    return {
      picture: picture.draft,
      audio: audio.draft,
      sources: picture.view.sourceCuts,
      media: audio.media,
      assets: timeline.visualMedia.assets,
      frame: frame.value,
      selectedAudio: timeline.selectedAudio.value
    };
  }

  const review = shallowRef<{
    base: EditContext;
    all: EditPlan;
    selected: number[];
  } | null>(null);
  const canUndo = computed(() => timelineHistory.value.canUndo);
  function clear() {
    review.value = null;
    proposal.value = null;
    before.value = false;
  }
  function current(base: EditContext) {
    return (
      base.picture === picture.draft &&
      base.audio === audio.draft &&
      base.sources === picture.view?.sourceCuts
    );
  }
  watch(
    [
      () => picture.draft,
      () => audio.draft,
      () => picture.view,
      captions.captionChanged
    ],
    () => {
      if (!review.value) return;
      clear();
      feedback(
        '직접 편집한 내용을 유지하고 이전 제안을 닫았어요. 바뀐 상태에서 다시 요청해 주세요.'
      );
    },
    { flush: 'sync' }
  );

  function inspect(at: number) {
    stopPlayback();
    seek(at / EDITOR_FPS);
  }
  function suggest(base: EditContext, actions: Operation[]) {
    if (!current(base))
      throw Error(
        '편집 내용이 바뀌었어요. 현재 장면을 확인하고 다시 요청해 주세요.'
      );
    if (blocked.value) throw Error(blocked.value);
    if (
      !audio.ready &&
      actions.some((a) =>
        [
          'SONG',
          'MIX',
          'REMOVE_RANGE',
          'RETIME',
          'VOLUME',
          'MUTE',
          'MUSIC_IN',
          'MUSIC_OUT',
          'ORIGINAL'
        ].includes(a.kind)
      )
    )
      throw Error(
        '음악을 다시 불러온 뒤 소리를 조절해 주세요. 화면과 자막은 지금도 편집할 수 있어요.'
      );
    const plan = buildPlan(base, actions);
    const first = plan.steps[0];
    if (!first) {
      feedback('이미 그렇게 설정되어 있어요.');
      return;
    }
    if (first.action.kind === 'SEEK') {
      inspect(first.frame);
      feedback(`${first.after}로 이동했어요.`);
      return;
    }
    review.value = { base, all: plan, selected: plan.steps.map((_, i) => i) };
    proposal.value = plan;
    before.value = false;
    stopPlayback();
    feedback('변경할 내용을 확인해 주세요. 적용할 항목만 고를 수 있어요.');
  }
  function toggle(index: number) {
    const editing = review.value;
    if (!editing || blocked.value) return;
    const selected = editing.selected.includes(index)
      ? editing.selected.filter((i) => i !== index)
      : [...editing.selected, index].sort((a, b) => a - b);
    try {
      const next = selected.length
        ? buildPlan(
            editing.base,
            selected.map((i) => editing.all.steps[i]!.action)
          )
        : null;
      review.value = { ...editing, selected };
      proposal.value = next;
      before.value = false;
      if (next?.steps[0]) inspect(next.steps[0].frame);
      else stopPlayback();
    } catch (error) {
      feedback((error as Error).message);
    }
  }
  function cancel() {
    const initial = review.value?.base.frame;
    clear();
    if (initial !== undefined) inspect(initial);
  }
  function apply(filter?: (action: Operation) => boolean) {
    let plan = proposal.value;
    const editing = review.value;
    if (!plan || !editing) {
      feedback('적용할 항목을 먼저 골라 주세요.');
      return;
    }
    if (blocked.value) {
      feedback(blocked.value);
      return;
    }
    if (!current(editing.base)) {
      clear();
      feedback('편집 내용이 바뀌어 이전 제안을 닫았어요.');
      return;
    }
    if (filter) {
      const subset = plan.steps.map((step) => step.action).filter(filter);
      if (!subset.length) {
        feedback('조건에 맞는 변경이 없어요. 적용할 항목을 골라 주세요.');
        return;
      }
      plan = buildPlan(editing.base, subset);
    }
    const videoChanged = !samePictureEdit(plan.picture, picture.draft);
    const audioChanged = !sameAudioEdit(plan.audio, audio.draft);
    stopPlayback();
    clear();
    if (!videoChanged && !audioChanged) {
      feedback('이미 같은 상태예요.');
      return;
    }
    // Each track uses exactly one existing history entry, even for multiple clauses.
    const group = videoChanged && audioChanged ? Symbol() : undefined;
    if (videoChanged) {
      captions.captionForm.value = null;
      picture.edit(plan.picture, group);
      if (plan.steps.some((s) => s.action.kind.includes('CAPTION')))
        captions.captionVisible.value = true;
    }
    if (audioChanged) audio.edit(plan.audio, group);
    historyTrack.value = audioChanged && !videoChanged ? 'audio' : 'picture';
    feedback(
      `${plan.steps.length}개를 편집에 적용했어요. “저장해 줘”라고 하면 프로젝트에 저장돼요.`
    );
  }
  function history(redo: boolean) {
    if (blocked.value) {
      feedback(blocked.value);
      return;
    }
    if (review.value) {
      cancel();
      feedback('적용 전 제안을 취소했어요.');
      return;
    }
    const direction = redo ? 'redo' : 'undo';
    const possible = redo ? 'canRedo' : 'canUndo';
    if (!timelineHistory.value[possible]) {
      feedback(redo ? '다시 실행할 편집이 없어요.' : '되돌릴 편집이 없어요.');
      return;
    }
    stopPlayback();
    timelineHistory.value[direction]();
    feedback(redo ? '다시 적용했어요.' : '방금 한 편집을 되돌렸어요.');
  }
  return {
    review,
    frame,
    blocked,
    canUndo,
    context,
    current,
    inspect,
    suggest,
    toggle,
    cancel,
    apply,
    history
  };
}

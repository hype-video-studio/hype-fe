import { ArrowUpRight, LoaderCircle, Upload } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { timecode, type Script, type ScriptCut } from '../studio';
import { StudioPhotoChoices } from './studio-photo-choices';

const field =
  'mt-1 block w-full rounded-md border border-(--edit-separator) bg-black/20 px-2 py-1.5 text-sm text-[CanvasText] outline-offset-2 focus-visible:outline-(--edit-accent)';
const label = 'block text-xs text-(--edit-secondary)';
const editButton =
  'min-h-8 shrink-0 cursor-pointer rounded-sm px-2 text-xs text-(--edit-accent) focus-visible:outline-(--edit-accent) disabled:cursor-default disabled:opacity-45';

export type ScriptDraft =
  | { kind: 'details'; values: Pick<Script, 'title' | 'musicStyle'>; revision: string | null }
  | { kind: 'cut'; values: ScriptCut; revision: string | null };

type Props = {
  script: Script;
  active: number;
  revision: string | null;
  draft: ScriptDraft | null;
  editable: boolean;
  preparing: boolean;
  saving: boolean;
  error: string;
  lyrics: boolean;
  music: boolean;
  photoSource: (index: number) => string | null;
  onPhotoError: (index: number) => void;
  optionsUrl?: string;
  onChoosePhoto: (index: number, id: string, revision: string) => Promise<boolean>;
  onUploadPhoto?: (index: number, file: File, revision: string) => Promise<string | null>;
  onSelect: (seconds: number) => void;
  onEdit: (draft: ScriptDraft | null) => void;
  onSave: (script: Script, revision: string | null) => Promise<void>;
};

export function StudioScript({
  script, active, revision, draft, editable, preparing, saving, error, lyrics, music,
  photoSource, onPhotoError, optionsUrl, onChoosePhoto, onUploadPhoto, onSelect, onEdit, onSave
}: Props) {
  const id = useId();
  const target = draft?.kind === 'cut' ? draft.values.startSecond : draft?.kind;
  const previousTarget = useRef(target);
  const [photoCut, setPhotoCut] = useState<number | null>(null);
  const [photoError, setPhotoError] = useState<{ index: number; message: string } | null>(null);
  const editLocked = Boolean(draft) || saving || !editable;
  const valid = draft?.kind === 'cut'
    ? [draft.values.title, draft.values.place, draft.values.scene, draft.values.motion].every((value) => value.trim())
    : Boolean(draft?.values.title.trim());

  useEffect(() => {
    const previous = previousTarget.current;
    if (target !== undefined) {
      document.getElementById(`${id}-input-${target}`)?.focus();
    } else if (previous !== undefined) {
      document.getElementById(`${id}-edit-${previous}`)?.focus();
    }
    previousTarget.current = target;
  }, [id, target]);

  function editCut(change: Partial<Pick<ScriptCut, 'title' | 'place' | 'scene' | 'motion' | 'lyric' | 'continuePrevious'>>) {
    if (draft?.kind === 'cut') onEdit({ ...draft, values: { ...draft.values, ...change } });
  }

  function closeOnEscape(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing || saving) return;
    event.preventDefault();
    onEdit(null);
  }

  function finishEdit() {
    if (!draft || !valid || !editable || saving) return;
    const unchanged = draft.kind === 'details'
      ? draft.values.title === script.title && draft.values.musicStyle === script.musicStyle
      : draft.values === script.cuts.find((cut) => cut.startSecond === target);
    if (unchanged) {
      onEdit(null);
      return;
    }
    const next = draft.kind === 'details'
      ? { ...script, ...draft.values }
      : { ...script, cuts: script.cuts.map((cut) => cut.startSecond === target ? draft.values : cut) };
    void onSave(next, draft.revision);
  }

  const actions = (
    <div className="space-y-2">
      {error && <p role="alert" className="text-xs leading-relaxed text-red-300 break-keep">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" className="min-h-9 cursor-pointer rounded-md px-3 text-xs text-(--edit-secondary) focus-visible:outline-(--edit-accent) disabled:opacity-45"
          onClick={() => onEdit(null)} onKeyDown={closeOnEscape} disabled={saving}>
          취소
        </button>
        <button type="button" className="min-h-9 cursor-pointer rounded-md bg-(--edit-accent) px-3 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-45"
          onClick={finishEdit} onKeyDown={closeOnEscape} disabled={saving || !editable || !valid}>
          수정 완료
        </button>
      </div>
      {saving && <output className="block text-right text-xs text-(--edit-secondary)">저장 중…</output>}
    </div>
  );

  return (
    <>
      {draft?.kind === 'details' ? (
        <fieldset aria-label="영상 정보 수정" disabled={saving} className="space-y-2">
          <label className={label}>
            영상 제목
            <input id={`${id}-input-details`} className={field} maxLength={100} value={draft.values.title}
              onKeyDown={closeOnEscape}
              onChange={(event) => onEdit({ ...draft, values: { ...draft.values, title: event.target.value } })} />
          </label>
          {music && (
            <label className={label}>
              음악 스타일
              <input className={field} maxLength={180} value={draft.values.musicStyle ?? ''}
                onKeyDown={closeOnEscape}
                onChange={(event) => onEdit({ ...draft, values: { ...draft.values, musicStyle: event.target.value } })} />
            </label>
          )}
          {actions}
        </fieldset>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-semibold break-keep">{script.title}</h1>
            {editable && (
              <button id={`${id}-edit-details`} type="button" className={editButton} disabled={editLocked}
                onClick={() => onEdit({ kind: 'details', values: { title: script.title, musicStyle: script.musicStyle }, revision })}>
                {music ? '제목·음악 수정' : '제목 수정'}
              </button>
            )}
          </div>
          {music && script.musicStyle && (
            <p className="mt-1 text-xs text-(--edit-secondary) break-keep">음악 · {script.musicStyle}</p>
          )}
        </>
      )}
      <ol aria-label="전체 영상 대본" className="mt-3 divide-y divide-(--edit-separator)">
        {script.cuts.map((saved, index) => {
          const editingCut = draft?.kind === 'cut' && target === saved.startSecond;
          const cut = editingCut ? draft.values : saved;
          const placeChanged = cut.place.trim() !== saved.place;
          const replaceReference = placeChanged && saved.photo?.origin !== 'UPLOAD';
          const source = replaceReference ? null : photoSource(index);
          const fetchingPhoto = (replaceReference && saving) || (preparing && !saved.photo);
          const photoStatus = replaceReference ? '저장 후 검색'
            : saved.photo ? '사진 불러오기 실패' : '사용 가능한 사진 없음';

          return (
            <li key={saved.startSecond} className="py-3 first:pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-current={index === active ? 'true' : undefined}
                  className="group flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-sm text-left focus-visible:outline-(--edit-accent) aria-current:text-(--edit-accent)"
                  onClick={() => onSelect(saved.startSecond)}
                >
                  <span className="grid aspect-video w-16 shrink-0 place-items-center overflow-hidden rounded-md border border-(--edit-separator) bg-black/20 group-aria-current:border-(--edit-accent) sm:w-20">
                    {source ? (
                      // The studio serves references through its authenticated endpoint.
                      // oxlint-disable-next-line nextjs/no-img-element
                      <img src={source} alt={`${saved.place} ${saved.photo?.origin === 'AI' ? 'AI 생성 이미지' : '참조 사진'}`} width={80} height={45}
                        loading="lazy" decoding="async" className="size-full object-cover"
                        ref={(image) => {
                          if (image?.complete && image.naturalWidth === 0) onPhotoError(index);
                        }}
                        onError={() => onPhotoError(index)} />
                    ) : fetchingPhoto ? (
                      <LoaderCircle size={15} aria-hidden
                        className="animate-spin text-(--edit-secondary) motion-reduce:animate-none" />
                    ) : (
                      <span className="px-1 text-center text-[10px] leading-3 break-keep text-(--edit-secondary)">
                        {photoStatus}
                      </span>
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold break-keep">{saved.title}</span>
                    <span className="block text-xs tabular-nums text-(--edit-secondary) whitespace-nowrap">
                      {timecode(saved.startSecond)}–{timecode(saved.endSecond)}
                    </span>
                  </span>
                </button>
                {editable && !editingCut && (
                  <button id={`${id}-edit-${saved.startSecond}`} type="button" className={editButton}
                    aria-label={`컷 ${index + 1} 수정`} disabled={editLocked}
                    onClick={() => onEdit({ kind: 'cut', values: saved, revision })}>
                    수정
                  </button>
                )}
              </div>
              {editingCut ? (
                <fieldset aria-label={`컷 ${index + 1} 수정`} disabled={saving} className="mt-2 space-y-2">
                  <label className={label}>
                    컷 제목
                    <input id={`${id}-input-${saved.startSecond}`} className={field} maxLength={60} value={cut.title}
                      onKeyDown={closeOnEscape}
                      onChange={(event) => editCut({ title: event.target.value })} />
                  </label>
                  <label className={label}>
                    장소
                    <input className={field} maxLength={100} value={cut.place}
                      onKeyDown={closeOnEscape}
                      onChange={(event) => editCut({ place: event.target.value })} />
                  </label>
                  <label className={label}>
                    장면 설명
                    <textarea className={field} maxLength={350} rows={2} value={cut.scene}
                      onKeyDown={closeOnEscape}
                      onChange={(event) => editCut({ scene: event.target.value })} />
                  </label>
                  <label className={label}>
                    영상 생성 지시
                    <textarea className={field} maxLength={550} rows={3} value={cut.motion}
                      onKeyDown={closeOnEscape}
                      onChange={(event) => editCut({ motion: event.target.value })} />
                  </label>
                  {index > 0 && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-(--edit-secondary)">
                      <input type="checkbox" checked={Boolean(cut.continuePrevious)}
                        className="accent-(--edit-accent)"
                        onKeyDown={closeOnEscape}
                        onChange={(event) => editCut({ continuePrevious: event.target.checked })} />
                      이전 컷과 동작 이어가기
                    </label>
                  )}
                  {lyrics && (
                    <label className={label}>
                      가사
                      <textarea className={field} maxLength={100} rows={2} value={cut.lyric ?? ''}
                        onKeyDown={closeOnEscape}
                        onChange={(event) => editCut({ lyric: event.target.value })} />
                    </label>
                  )}
                  {actions}
                </fieldset>
              ) : (
                <>
                  <p className="mt-1 text-xs text-(--edit-secondary) break-keep">{saved.place}</p>
                  <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap break-keep">{saved.scene}</p>
                  <details className="mt-2 text-xs text-(--edit-secondary)">
                    <summary className="w-fit cursor-pointer rounded-sm focus-visible:outline-(--edit-accent)">영상 생성 지시</summary>
                    <p className="mt-1 leading-relaxed whitespace-pre-wrap break-words">{saved.motion}</p>
                  </details>
                  {lyrics && saved.lyric && (
                    <p className="mt-2 text-xs whitespace-pre-wrap break-keep">가사 · {saved.lyric}</p>
                  )}
                </>
              )}
              {saved.photo?.sourceUrl && !replaceReference && (
                <a className="mt-2 inline-flex cursor-pointer flex-wrap items-center gap-x-1 text-xs text-(--edit-secondary) underline underline-offset-4"
                  href={saved.photo.sourceUrl} target="_blank" rel="noreferrer">
                  {saved.photo.credit} · {saved.photo.license} <ArrowUpRight size={12} aria-hidden />
                </a>
              )}
              {saved.photo?.origin && !replaceReference && (
                <p className="mt-2 text-xs text-(--edit-secondary)">
                  {saved.photo.origin === 'AI' ? 'AI 생성 이미지 · OpenAI' : '내 사진 · 직접 업로드'}
                </p>
              )}
              {saved.photo?.licenseUrl && !replaceReference && (
                <a href={saved.photo.licenseUrl} target="_blank" rel="noreferrer"
                  className="ml-2 text-xs text-(--edit-secondary) underline underline-offset-4">이용 조건</a>
              )}
              {optionsUrl && revision && editable && !draft && (
                <div className="mt-1">
                  <div className="flex flex-wrap items-center gap-x-4">
                    <button type="button" aria-expanded={photoCut === saved.startSecond}
                      aria-label={`컷 ${index + 1} ${photoCut === saved.startSecond ? '사진 후보 닫기' : '사진 후보 보기'}`}
                      className="min-h-8 cursor-pointer rounded-sm text-xs text-(--edit-accent) focus-visible:outline-(--edit-accent)"
                      disabled={saving}
                      onClick={() => setPhotoCut(photoCut === saved.startSecond ? null : saved.startSecond)}>
                      {photoCut === saved.startSecond ? '사진 후보 닫기' : '사진 후보 보기'}
                    </button>
                    {onUploadPhoto && (
                      <label className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-sm text-xs text-(--edit-accent) focus-within:outline-2">
                        <Upload size={12} aria-hidden /> 내 사진 올리기
                        <input type="file" className="sr-only" accept="image/jpeg,image/png" disabled={saving}
                          aria-label={`컷 ${index + 1} 내 사진 올리기`}
                          onChange={async (event) => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = '';
                            if (!file) return;
                            setPhotoError(null);
                            const message = await onUploadPhoto(index, file, revision);
                            if (message) setPhotoError({ index, message });
                            else setPhotoCut(null);
                          }} />
                      </label>
                    )}
                  </div>
                  {photoError?.index === index && <p role="alert" className="text-xs text-red-300">{photoError.message}</p>}
                  {photoCut === saved.startSecond && (
                    <StudioPhotoChoices key={revision} url={optionsUrl + '/photos/' + index + '/choices'}
                      saving={saving} selectedUrl={saved.photo?.url}
                      onChoose={async (id) => {
                        const saved = await onChoosePhoto(index, id, revision);
                        if (saved) setPhotoCut(null);
                        return saved;
                      }} />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

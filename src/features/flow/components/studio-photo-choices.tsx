import { useEffect, useState } from 'react';
import type { Photo } from '../studio';

type PhotoChoice = { id: string; photo: Photo };

export function StudioPhotoChoices({ url, saving, selectedUrl, onChoose }: {
  url: string;
  saving: boolean;
  selectedUrl: string | undefined;
  onChoose: (id: string) => Promise<boolean>;
}) {
  const [choices, setChoices] = useState<PhotoChoice[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal
        });
        if (!response.ok) throw new Error();
        const photos: PhotoChoice[] = await response.json();
        if (!controller.signal.aborted) setChoices(photos);
      } catch {
        if (!controller.signal.aborted) {
          setChoices([]);
          setError('사진 후보를 불러오지 못했어요.');
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [url, attempt]);

  if (!choices) return <output className="mt-2 block text-xs text-(--edit-secondary)">사진 후보를 찾고 있어요.</output>;

  return (
    <div className="mt-2 space-y-2">
      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}{' '}
          <button type="button" className="cursor-pointer underline underline-offset-2"
            onClick={() => { setError(''); setChoices(null); setAttempt((value) => value + 1); }}>
            다시 시도
          </button>
        </p>
      )}
      {!choices.length && !error && <p className="text-xs text-(--edit-secondary)">이 장소에 사용할 사진 후보가 없어요.</p>}
      <ul aria-label="사진 후보" className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        {choices.map(({ id, photo }) => {
          const current = selectedUrl === photo.url;
          return (
            <li key={id} className="min-w-0 overflow-hidden rounded-md border border-(--edit-separator) bg-black/15">
              <button type="button" disabled={saving || current} className="block w-full text-left focus-visible:outline-(--edit-accent) disabled:opacity-65"
                onClick={async () => {
                  setError('');
                  if (!await onChoose(id)) setError('사진을 저장하지 못했어요. 최신 대본을 확인해 주세요.');
                }}>
                {/* oxlint-disable-next-line nextjs/no-img-element */}
                <img src={url + '/' + id} alt="" loading="lazy" className="aspect-video w-full object-cover" />
                <span className="block px-2 py-1 text-xs">{current ? '사용 중' : '이 사진 사용'}</span>
              </button>
              {photo.sourceUrl ? (
                <a href={photo.sourceUrl} target="_blank" rel="noreferrer" title={photo.license}
                  className="block truncate px-2 pb-1 text-[10px] text-(--edit-secondary) underline underline-offset-2">
                  {photo.credit}
                </a>
              ) : <span className="block truncate px-2 pb-1 text-[10px] text-(--edit-secondary)">{photo.license}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

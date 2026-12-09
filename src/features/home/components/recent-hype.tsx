import Link from 'next/link';
import { apiUrl } from '@/lib/api-url';
import { getSessionCookieHeader } from '@/lib/session-cookie';
import { studioEditorHref, studioUrl, type StudioView } from '@/features/flow/studio';
import { DeleteHypeButton } from './delete-hype-button';
import { HypeCardLogo } from './hype-card-logo';

type RecentFlow = {
  id: string;
  title: string;
  status: StudioView['status'];
  coverCutIndex: number | null;
};

const statusLabels: Record<NonNullable<StudioView['status']>, string> = {
  SCRIPT_PENDING: '대본 준비 중',
  SCRIPT_FAILED: '대본 다시 시도',
  REVIEW: '대본 검토',
  VIDEO_PENDING: '영상 생성 중',
  VIDEO_FAILED: '영상 다시 시도',
  VIDEO_UNCERTAIN: '영상 확인 필요',
  COMPLETE: '영상 완성'
};

type RecentResult =
  | { kind: 'login' | 'error' }
  | { kind: 'ready'; items: RecentFlow[]; hasMore: boolean };

async function loadRecent(page: number): Promise<RecentResult> {
  const cookie = await getSessionCookieHeader();
  if (!cookie) return { kind: 'login' };

  try {
    const response = await fetch(`${apiUrl}/api/flows?page=${page}`, {
      headers: { Cookie: cookie },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000)
    });
    if (response.status === 401) return { kind: 'login' };
    if (!response.ok) return { kind: 'error' };
    const data: { items: RecentFlow[]; hasMore: boolean } = await response.json();
    return { kind: 'ready', ...data };
  } catch {
    return { kind: 'error' };
  }
}

function recentHref(page: number) {
  return (page === 1 ? '/' : `/?recentPage=${page}`) + '#recent-hype-title';
}

export async function RecentHype({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  const { recentPage } = await searchParams;
  const proposed = typeof recentPage === 'string' ? Number(recentPage) : 1;
  const page = Number.isInteger(proposed) && proposed >= 1 && proposed <= 2_147_483_647 ? proposed : 1;
  const recent = await loadRecent(page);

  if (recent.kind !== 'ready' || recent.items.length === 0) {
    const message = recent.kind === 'login'
      ? '로그인하면 최근 작업을 볼 수 있어요.'
      : recent.kind === 'error'
        ? '최근 작업을 불러오지 못했어요.'
        : page > 1 ? '이 페이지에는 작업이 없어요.' : '아직 제작한 Hype가 없습니다.';
    return (
      <>
        <div className="relative isolate flex h-[360px] w-80 max-w-full items-center justify-center overflow-hidden rounded-2xl bg-black p-6">
          <HypeCardLogo />
          <p className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/60 via-black/30 to-transparent px-4 pt-6 pb-4 text-sm font-medium text-white">
            {message}
          </p>
        </div>
        {recent.kind === 'ready' && page > 1 && (
          <Link href={recentHref(1)} className="mt-4 inline-block text-sm text-white/75 underline">최근 작업으로 돌아가기</Link>
        )}
      </>
    );
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {recent.items.map((flow) => (
          <li key={flow.id} className="relative min-w-0">
            <Link
              href={flow.status ? studioEditorHref(flow.id) : `/flow/${encodeURIComponent(flow.id)}`}
              prefetch={false}
              className="group relative isolate flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-black p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3182f6] sm:p-6"
            >
              <HypeCardLogo />
              {flow.coverCutIndex !== null && (
                <span
                  aria-hidden
                  className="absolute inset-0 bg-cover bg-center motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105"
                  style={{ backgroundImage: `url("${studioUrl(flow.id)}/photos/${flow.coverCutIndex}")` }}
                />
              )}
              <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/95 via-black/75 to-transparent px-3 pt-8 pb-3 text-white sm:px-4">
                <span className="block text-xs text-white/80">{flow.status ? statusLabels[flow.status] : '소재 선택'}</span>
                <span className="mt-1 line-clamp-2 text-sm font-semibold break-keep wrap-anywhere" title={flow.title}>{flow.title}</span>
              </div>
            </Link>
            <DeleteHypeButton id={flow.id} title={flow.title}
              generating={flow.status === 'SCRIPT_PENDING' || flow.status === 'VIDEO_PENDING'} />
          </li>
        ))}
      </ul>
      {(page > 1 || recent.hasMore) && (
        <nav aria-label="최근 제작 목록 페이지" className="mt-4 flex gap-4 text-sm text-white/75">
          {page > 1 && <Link href={recentHref(page - 1)} className="underline underline-offset-4">더 최근 작업</Link>}
          {recent.hasMore && <Link href={recentHref(page + 1)} className="underline underline-offset-4">이전 작업</Link>}
        </nav>
      )}
    </>
  );
}

import { apiUrl } from '@/lib/api-url';
import { getSessionCookieHeader } from '@/lib/session-cookie';
import { notFound, redirect } from 'next/navigation';
import { FlowWorkspace } from '@/features/flow/components/flow-workspace';
import { loadStudio } from '@/features/flow/load-studio';
import { studioEditorHref } from '@/features/flow/studio';

export default async function FlowPage({ params }: PageProps<'/flow/[id]'>) {
  const { id } = await params;
  const view = await loadStudio(id);
  if (view.selection) redirect(studioEditorHref(id));
  const cookie = await getSessionCookieHeader();
  if (!cookie) redirect('/');
  const response = await fetch(
    `${apiUrl}/api/flows/${encodeURIComponent(id)}`,
    {
      headers: { Cookie: cookie },
      cache: 'no-store'
    }
  );
  if (response.status === 401) redirect('/');
  if (response.status === 400 || response.status === 404) notFound();
  if (!response.ok) throw new Error('저장된 주제를 불러오지 못했습니다.');
  const { ideas } = await response.json();
  return <FlowWorkspace key={id} id={id} initial={view} initialIdeas={ideas} />;
}

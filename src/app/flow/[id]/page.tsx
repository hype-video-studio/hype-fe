import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { IdeationWorkspace } from '@/features/ideation/components/ideation-workspace';

const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

export default async function FlowPage({ params }: PageProps<'/flow/[id]'>) {
  const { id } = await params;
  const session = (await cookies()).get('HYPE_SESSION');
  if (!session?.value) redirect('/');
  const response = await fetch(
    `${apiUrl}/api/flows/${encodeURIComponent(id)}`,
    {
      headers: { Cookie: `HYPE_SESSION=${encodeURIComponent(session.value)}` },
      cache: 'no-store'
    }
  );
  if (response.status === 401) redirect('/');
  if (response.status === 400 || response.status === 404) notFound();
  if (!response.ok) throw new Error('저장된 주제를 불러오지 못했습니다.');
  const { prompt } = await response.json();
  return <IdeationWorkspace key={id} initialPrompt={prompt} />;
}

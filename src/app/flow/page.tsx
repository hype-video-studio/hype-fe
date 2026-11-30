import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { IdeationWorkspace } from '@/features/ideation/components/ideation-workspace';

async function Flow({
  searchParams
}: Pick<PageProps<'/flow'>, 'searchParams'>) {
  const { prompt } = await searchParams;
  const initialPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (!initialPrompt) redirect('/');

  return (
    <IdeationWorkspace key={initialPrompt} initialPrompt={initialPrompt} />
  );
}

export default function FlowPage({ searchParams }: PageProps<'/flow'>) {
  return (
    <Suspense fallback={null}>
      <Flow searchParams={searchParams} />
    </Suspense>
  );
}

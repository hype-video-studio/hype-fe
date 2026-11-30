import { redirect } from 'next/navigation';
import { IdeationWorkspace } from '@/features/ideation/components/ideation-workspace';

export default async function FlowPage({ searchParams }: PageProps<'/flow'>) {
  const { prompt } = await searchParams;
  const initialPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (!initialPrompt) redirect('/');

  return (
    <IdeationWorkspace key={initialPrompt} initialPrompt={initialPrompt} />
  );
}

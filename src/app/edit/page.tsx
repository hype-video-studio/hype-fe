import { redirect } from 'next/navigation';
import { FlowWorkspace } from '@/features/flow/components/flow-workspace';
import { loadStudio } from '@/features/flow/load-studio';

export default async function EditPage({ searchParams }: PageProps<'/edit'>) {
  const { flow } = await searchParams;
  if (typeof flow !== 'string' || !flow) redirect('/');
  const view = await loadStudio(flow);
  if (!view.selection) {
    redirect('/flow/' + encodeURIComponent(flow));
  }
  return <FlowWorkspace key={flow} id={flow} initial={view} editing />;
}

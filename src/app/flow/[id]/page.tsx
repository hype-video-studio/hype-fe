import { redirect } from 'next/navigation';
import { FlowWorkspace } from '@/features/flow/components/flow-workspace';
import { loadStudio } from '@/features/flow/load-studio';
import { studioEditorHref } from '@/features/flow/studio';

export default async function FlowPage({ params }: PageProps<'/flow/[id]'>) {
  const { id } = await params;
  const view = await loadStudio(id);
  if (view.selection) redirect(studioEditorHref(id));
  return <FlowWorkspace key={id} id={id} initial={view} />;
}

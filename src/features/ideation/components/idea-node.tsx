import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Check } from 'lucide-react';
import { IDEA_KIND_META } from '@/features/ideation/components/idea-kind-meta';
import type { Idea } from '@/features/ideation/shared/mock-ideas';

export type IdeaNodeType = Node<{ idea: Idea }, 'idea'>;

export function IdeaNode({ data }: NodeProps<IdeaNodeType>) {
  const { idea } = data;
  const { label, Icon, chipClass, selectedClass } = IDEA_KIND_META[idea.kind];

  return (
    <div className="w-[300px]">
      <article
        className={`relative rounded-2xl bg-[#1c1c1e] p-4 ring-1 transition-[opacity,translate] duration-500 ease-out starting:translate-x-2 starting:opacity-0 ${selectedClass}`}
      >
        <p className="flex items-center justify-between">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${chipClass}`}
          >
            <Icon className="size-3" />
            {label}
          </span>
          <span className="flex items-center gap-1 text-[11px] font-medium text-white/45">
            <Check className="size-3" strokeWidth={3} />
            선택한 아이디어
          </span>
        </p>
        <h3 className="mt-3 text-[15px] leading-snug font-semibold break-keep text-white">
          {idea.title}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed break-keep text-white/55">
          {idea.hook}
        </p>
      </article>
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="opacity-0"
      />
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="opacity-0"
      />
    </div>
  );
}

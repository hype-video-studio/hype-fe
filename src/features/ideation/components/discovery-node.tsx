import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

export type DiscoveryNodeType = Node<{ prompt: string }, 'discovery'>;

export function DiscoveryNode({ data }: NodeProps<DiscoveryNodeType>) {
  return (
    <div>
      <div className="relative max-w-56 rounded-2xl bg-[#1c1c1e] px-6 py-4 text-[15px] font-semibold whitespace-pre-wrap break-keep wrap-anywhere text-white ring-1 ring-white/[0.08] transition-opacity duration-300 starting:opacity-0">
        {data.prompt}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="opacity-0"
      />
    </div>
  );
}

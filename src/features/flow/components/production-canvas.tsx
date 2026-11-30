import '@xyflow/react/dist/style.css';

import {
  Background,
  BackgroundVariant,
  ReactFlow,
  useReactFlow,
  type Dimensions,
  type FitViewOptions,
  type NodeChangeset,
  type NodeTypes
} from '@xyflow/react';
import { CircleCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CutNode } from './cut-node';
import { DiscoveryNode } from './discovery-node';
import { IdeaNode } from './idea-node';
import { LyricsNode } from './lyrics-node';
import { PlatformNode } from './platform-node';
import { buildFlow, getCameraFocus, type FlowNode } from './flow-graph';
import { isFullyPublished, type ProducingSession } from '../flow-session';
import { VideoNode } from './video-node';

const nodeTypes = {
  discovery: DiscoveryNode,
  idea: IdeaNode,
  lyrics: LyricsNode,
  cut: CutNode,
  video: VideoNode,
  platform: PlatformNode
} satisfies NodeTypes;

const FIT_VIEW_OPTIONS = {
  // The extra bottom padding keeps the docked composer clear of the nodes.
  padding: { x: '48px', top: '72px', bottom: '140px' },
  maxZoom: 1,
  duration: 600
} satisfies FitViewOptions;

export function ProductionCanvas({
  session,
  onConfirmLyrics
}: {
  session: ProducingSession;
  onConfirmLyrics: () => void;
}) {
  const { fitView } = useReactFlow<FlowNode>();
  const [measured, setMeasured] = useState<Record<string, Dimensions>>({});
  const framed = useRef(false);

  // Nodes are derived from the session, so keep React Flow's measurements
  // here; otherwise every rebuilt node object would be measured again.
  function handleNodesChange(changes: NodeChangeset<FlowNode>) {
    const sizes: Record<string, Dimensions> = {};
    for (const change of changes) {
      if (change.type === 'dimensions' && change.dimensions) {
        sizes[change.id] = change.dimensions;
      }
    }
    if (Object.keys(sizes).length > 0) {
      setMeasured((current) => ({ ...current, ...sizes }));
    }
  }

  const flow = buildFlow(session, { confirmLyrics: onConfirmLyrics });
  const nodes = flow.nodes.map((node): FlowNode => {
    const size = measured[node.id];
    return size ? { ...node, measured: size } : node;
  });

  const focus = getCameraFocus(session);
  const focusKey = Array.isArray(focus) ? focus.join(',') : focus;

  useEffect(() => {
    void fitView({
      ...FIT_VIEW_OPTIONS,
      // The board opens already framed on the prompt and the chosen idea;
      // only later steps glide the camera.
      duration: framed.current ? FIT_VIEW_OPTIONS.duration : 0,
      nodes:
        focusKey === 'all'
          ? undefined
          : focusKey.split(',').map((id) => ({ id }))
    }).then(() => {
      framed.current = true;
    });
  }, [focusKey, fitView]);

  return (
    <div className="absolute inset-0 transition-opacity duration-500 ease-out starting:opacity-0">
      <ReactFlow
        aria-label="영상 제작 보드"
        className="[--xy-background-color:transparent] [--xy-edge-stroke-width:1.5] [&_.react-flow\_\_edge-path]:[transition:stroke_300ms]"
        nodes={nodes}
        edges={flow.edges}
        nodeTypes={nodeTypes}
        onNodesChange={handleNodesChange}
        nodeOrigin={[0, 0.5]}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        minZoom={0.3}
        maxZoom={1.5}
      >
        <Background
          variant={BackgroundVariant.Dots}
          bgColor="transparent"
          gap={24}
          size={1}
          color="rgba(148, 163, 184, 0.14)"
        />
      </ReactFlow>

      {isFullyPublished(session) && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center px-16">
          <output className="flex items-center gap-2 rounded-full bg-[#2c2c2e]/80 px-4 py-2 text-[13px] font-medium text-white/85 shadow-[0_8px_32px_rgba(0,0,0,0.4)] ring-1 ring-white/[0.08] backdrop-blur-xl transition-[opacity,translate] duration-500 ease-out starting:-translate-y-2 starting:opacity-0">
            <CircleCheck className="size-4 text-[#30d158]" />
            TikTok · YouTube · Instagram에 게시했어요
          </output>
        </div>
      )}
    </div>
  );
}

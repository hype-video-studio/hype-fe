'use client';

import '@xyflow/react/dist/style.css';

import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Dimensions,
  type FitViewOptions,
  type NodeChangeset,
  type NodeTypes
} from '@xyflow/react';
import { CircleCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ChatComposer } from '@/features/ideation/components/chat-composer';
import { CutNode } from '@/features/ideation/components/cut-node';
import { DiscoveryNode } from '@/features/ideation/components/discovery-node';
import { IdeaChooser } from '@/features/ideation/components/idea-chooser';
import { IdeaNode } from '@/features/ideation/components/idea-node';
import { LyricsNode } from '@/features/ideation/components/lyrics-node';
import { PlatformNode } from '@/features/ideation/components/platform-node';
import {
  buildFlow,
  getCameraFocus,
  getNextStep,
  isFullyPublished,
  type FlowNode,
  type ProducingSession,
  type Session
} from '@/features/ideation/components/production-flow';
import { VideoNode } from '@/features/ideation/components/video-node';
import type { Idea } from '@/features/ideation/shared/mock-ideas';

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

function ProductionCanvas({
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

export function IdeationWorkspace({
  initialPrompt
}: {
  initialPrompt: string;
}) {
  const [session, setSession] = useState<Session>({
    phase: 'discovering',
    prompt: initialPrompt
  });

  // Advance the mock pipeline. Any session change (a picked idea, confirmed
  // lyrics) or navigation away clears the pending timer.
  useEffect(() => {
    const step = getNextStep(session);
    if (!step) return;
    const timer = window.setTimeout(() => setSession(step.session), step.after);
    return () => window.clearTimeout(timer);
  }, [session]);

  function pickIdea(idea: Idea) {
    if (session.phase !== 'choosing' || session.picked) return;
    setSession({ ...session, picked: idea });
  }

  function confirmLyrics() {
    if (session.phase !== 'producing') return;
    const { production } = session;
    if (production.stage !== 'lyrics-ready') return;
    setSession({
      ...session,
      production: {
        stage: 'rendering',
        lyrics: production.lyrics,
        renderedCuts: 0
      }
    });
  }

  const producing = session.phase === 'producing';

  return (
    <div className="dark relative flex flex-1 flex-col">
      {producing ? (
        <ReactFlowProvider>
          <ProductionCanvas session={session} onConfirmLyrics={confirmLyrics} />
        </ReactFlowProvider>
      ) : (
        <IdeaChooser
          prompt={session.prompt}
          ideas={session.phase === 'choosing' ? session.ideas : null}
          picked={session.phase === 'choosing' ? session.picked : null}
          onPick={pickIdea}
        />
      )}

      {/* Kept at the same position in the tree for both stages so a draft
          typed while choosing survives the switch to the board. The board
          docks it over the canvas; the cards keep it in the page flow so
          it never covers them on short screens. */}
      <div
        className={
          producing
            ? 'pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center'
            : 'mt-auto flex justify-center pt-6'
        }
      >
        <div className="pointer-events-auto w-full max-w-3xl">
          <ChatComposer busy={session.phase === 'discovering'} />
        </div>
      </div>
    </div>
  );
}

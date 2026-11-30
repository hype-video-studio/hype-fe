import type { Edge } from '@xyflow/react';
import type { CutNodeType } from './cut-node';
import type { DiscoveryNodeType } from './discovery-node';
import { IDEA_KIND_META } from './idea-kind-meta';
import type { IdeaNodeType } from './idea-node';
import type { LyricsNodeType } from './lyrics-node';
import type { PlatformNodeType } from './platform-node';
import type { VideoNodeType } from './video-node';
import { CUT_SECONDS, PLATFORMS, type IdeaKind, type Platform } from '../model';
import { createCuts } from '../mocks/mock-production';
import {
  CUT_RENDER_MS,
  PLATFORM_UPLOAD_MS,
  isFullyPublished,
  type Production,
  type ProducingSession
} from '../flow-session';

export type FlowNode =
  | DiscoveryNodeType
  | IdeaNodeType
  | LyricsNodeType
  | CutNodeType
  | VideoNodeType
  | PlatformNodeType;

type FlowActions = {
  confirmLyrics: () => void;
};

const COLUMN_X = {
  discovery: 0,
  idea: 260,
  lyrics: 660,
  cut: 1060,
  video: 1392,
  platform: 1792
};
const CUT_ROW_GAP = 212;
const PLATFORM_ROW_GAP = 112;

const DISCOVERY_ID = 'discovery';
const LYRICS_ID = 'lyrics';
const VIDEO_ID = 'video';
const ideaId = (kind: IdeaKind) => `idea-${kind}`;
const cutId = (index: number) => `cut-${index}`;
const platformId = (platform: Platform) => `platform-${platform}`;

const PENDING_STROKE = 'rgba(235, 235, 245, 0.18)';

// Nodes are neither selectable nor draggable, so React Flow sets
// `pointer-events: none` on them; nodes with buttons must opt back in.
const INTERACTIVE_NODE_CLASS = '[pointer-events:all]!';

function rowY(order: number, count: number, gap: number, anchor = 0) {
  return anchor + (order - (count - 1) / 2) * gap;
}

function createEdge(
  source: string,
  target: string,
  state: 'active' | 'done' | 'pending',
  color: string
): Edge {
  return {
    id: `${source}->${target}`,
    source,
    target,
    selectable: false,
    // React Flow's built-in dash animation marks the step currently running.
    animated: state === 'active',
    style: {
      stroke: state === 'pending' ? PENDING_STROKE : color,
      strokeDasharray: state === 'pending' ? '4 6' : undefined
    }
  };
}

function cutStatus(
  production: Production,
  index: number
): CutNodeType['data']['status'] {
  if (production.stage !== 'rendering') return 'done';
  if (index < production.renderedCuts) return 'done';
  return index === production.renderedCuts ? 'rendering' : 'queued';
}

export function buildFlow(
  session: ProducingSession,
  actions: FlowActions
): { nodes: FlowNode[]; edges: Edge[] } {
  const { idea, production } = session;
  const color = IDEA_KIND_META[idea.kind].stroke;
  // Only the chosen idea reaches the board, so every column centres on the
  // prompt's row.
  const anchorY = 0;

  const nodes: FlowNode[] = [
    {
      id: DISCOVERY_ID,
      type: 'discovery',
      position: { x: COLUMN_X.discovery, y: anchorY },
      data: { prompt: session.prompt }
    },
    {
      id: ideaId(idea.kind),
      type: 'idea',
      position: { x: COLUMN_X.idea, y: anchorY },
      data: { idea }
    }
  ];
  const edges: Edge[] = [
    createEdge(DISCOVERY_ID, ideaId(idea.kind), 'done', color)
  ];

  const hasConfirmedLyrics =
    production.stage !== 'writing' && production.stage !== 'lyrics-ready';

  nodes.push({
    id: LYRICS_ID,
    type: 'lyrics',
    className: INTERACTIVE_NODE_CLASS,
    position: { x: COLUMN_X.lyrics, y: anchorY },
    data:
      production.stage === 'writing'
        ? { status: 'writing' }
        : production.stage === 'lyrics-ready'
          ? {
              status: 'ready',
              lyrics: production.lyrics,
              onConfirm: actions.confirmLyrics
            }
          : { status: 'confirmed', lyrics: production.lyrics }
  });
  edges.push(
    createEdge(
      ideaId(idea.kind),
      LYRICS_ID,
      hasConfirmedLyrics ? 'done' : 'active',
      color
    )
  );

  if (production.stage === 'writing' || production.stage === 'lyrics-ready') {
    return { nodes, edges };
  }

  const cuts = createCuts(production.lyrics);
  cuts.forEach((cut) => {
    const status = cutStatus(production, cut.index);
    nodes.push({
      id: cutId(cut.index),
      type: 'cut',
      position: {
        x: COLUMN_X.cut,
        y: rowY(cut.index, cuts.length, CUT_ROW_GAP, anchorY)
      },
      data: { cut, kind: idea.kind, status, renderMs: CUT_RENDER_MS }
    });
    edges.push(
      createEdge(
        LYRICS_ID,
        cutId(cut.index),
        status === 'queued'
          ? 'pending'
          : status === 'rendering'
            ? 'active'
            : 'done',
        color
      )
    );
  });

  if (production.stage === 'rendering') return { nodes, edges };

  nodes.push({
    id: VIDEO_ID,
    type: 'video',
    position: { x: COLUMN_X.video, y: anchorY },
    data: {
      title: idea.title,
      kind: idea.kind,
      cutCount: cuts.length,
      durationSeconds: cuts.length * CUT_SECONDS,
      status: production.stage === 'merging' ? 'merging' : 'ready'
    }
  });
  cuts.forEach((cut) => {
    edges.push(
      createEdge(
        cutId(cut.index),
        VIDEO_ID,
        production.stage === 'merging' ? 'active' : 'done',
        color
      )
    );
  });

  if (production.stage === 'merging') return { nodes, edges };

  PLATFORMS.forEach((platform, order) => {
    const isPublished = production.published.includes(platform);
    nodes.push({
      id: platformId(platform),
      type: 'platform',
      position: {
        x: COLUMN_X.platform,
        y: rowY(order, PLATFORMS.length, PLATFORM_ROW_GAP, anchorY)
      },
      data: {
        platform,
        status: isPublished ? 'published' : 'uploading',
        uploadMs: PLATFORM_UPLOAD_MS[platform]
      }
    });
    edges.push(
      createEdge(
        VIDEO_ID,
        platformId(platform),
        isPublished ? 'done' : 'active',
        color
      )
    );
  });

  return { nodes, edges };
}

/**
 * Node ids the camera should frame. The camera follows the running step and
 * pulls back to the whole journey once every platform is published.
 */
export function getCameraFocus(session: ProducingSession): string[] | 'all' {
  const { idea, production } = session;
  switch (production.stage) {
    case 'writing':
    case 'lyrics-ready':
      // Opening frame: prompt → chosen idea → lyrics, read left to right.
      return [DISCOVERY_ID, ideaId(idea.kind), LYRICS_ID];
    case 'rendering':
      return [
        LYRICS_ID,
        ...createCuts(production.lyrics).map(({ index }) => cutId(index))
      ];
    case 'merging':
      return [
        ...createCuts(production.lyrics).map(({ index }) => cutId(index)),
        VIDEO_ID
      ];
    case 'publishing':
      return isFullyPublished(session)
        ? 'all'
        : [VIDEO_ID, ...PLATFORMS.map(platformId)];
  }
}

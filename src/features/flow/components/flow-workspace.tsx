'use client';

import { ReactFlowProvider } from '@xyflow/react';
import { useEffect, useState } from 'react';
import { ChatComposer } from './chat-composer';
import { IdeaChooser } from './idea-chooser';
import { ProductionCanvas } from './production-canvas';
import { getNextStep, type Session } from '../flow-session';
import type { Idea } from '../model';

export function FlowWorkspace({ initialPrompt }: { initialPrompt: string }) {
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

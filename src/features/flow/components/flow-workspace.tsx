'use client';

import { apiUrl } from '@/lib/api-url';
import { ReactFlowProvider } from '@xyflow/react';
import { useEffect, useState } from 'react';
import { ChatComposer } from './chat-composer';
import { IdeaChooser } from './idea-chooser';
import { ProductionCanvas } from './production-canvas';
import { getNextStep, type Session } from '../flow-session';
import type { Idea } from '../model';

export function FlowWorkspace({
  id,
  initialPrompt,
  initialIdeas
}: {
  id: string;
  initialPrompt: string;
  initialIdeas: Idea[] | null;
}) {
  const [session, setSession] = useState<Session>(() =>
    initialIdeas
      ? {
          phase: 'choosing',
          prompt: initialPrompt,
          ideas: initialIdeas,
          picked: null
        }
      : { phase: 'discovering', prompt: initialPrompt }
  );
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (initialIdeas) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const response = await fetch(
          `${apiUrl}/api/flows/${encodeURIComponent(id)}/ideas`,
          {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
            signal: controller.signal
          }
        );
        if (controller.signal.aborted) return;
        if (response.status === 202) {
          timer = setTimeout(load, 2000);
          return;
        }
        if (!response.ok) throw new Error();
        const { ideas } = await response.json();
        if (!controller.signal.aborted) {
          setSession({
            phase: 'choosing',
            prompt: initialPrompt,
            ideas,
            picked: null
          });
        }
      } catch {
        if (!controller.signal.aborted)
          setError('아이디어를 불러오지 못했습니다.');
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, initialPrompt, initialIdeas, attempt]);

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
      ) : error ? (
        <div role="alert" className="py-10 text-center">
          <p>{error}</p>
          <button
            type="button"
            className="mt-3 rounded-lg bg-white/10 px-4 py-2"
            onClick={() => {
              setError('');
              setAttempt((value) => value + 1);
            }}
          >
            다시 시도
          </button>
        </div>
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
          <ChatComposer busy={session.phase === 'discovering' && !error} />
        </div>
      </div>
    </div>
  );
}

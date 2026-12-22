import type { PlanningStep, PlanningThread } from '#shared/planningThread';
import { topicNotice } from '#shared/prompt';

export class PlanningFailure extends Error {
  constructor(
    public status: number,
    message = ''
  ) {
    super(message);
  }
}

// POST streams from Spring use one JSON data field per event. Chunks can split
// anywhere, including inside a Korean character or between CR and LF.
export async function readPlanningStream(
  response: Response,
  step: (value: PlanningStep) => void
): Promise<PlanningThread> {
  if (
    !response.ok ||
    !response.body ||
    !response.headers.get('content-type')?.includes('text/event-stream')
  )
    throw new PlanningFailure(response.status);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) throw new PlanningFailure(502);
      buffer += value;
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop()!;
      for (const event of events) {
        const name = /^event: *(.*)$/m.exec(event)?.[1];
        const data = /^data: *(.*)$/m.exec(event)?.[1];
        if (!data || !name) continue;
        const payload = JSON.parse(data);
        if (name === 'step') step(payload);
        if (name === 'failure') throw new PlanningFailure(payload);
        if (name === 'notice')
          throw new PlanningFailure(422, topicNotice(payload)?.error);
        if (name === 'result' && payload.turns?.length) return payload;
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}
